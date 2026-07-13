-- Phase 3: Shared ledger

CREATE TYPE split_rule_type AS ENUM (
  '50_50',
  'proportional',
  '100_jorge',
  '100_paula',
  '80_20_paula',
  'custom',
  'temporal'
);

-- Split rules (vigentes y temporales)
CREATE TABLE split_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  relationship_id UUID NOT NULL REFERENCES financial_relationships(id) ON DELETE CASCADE,
  rule_type split_rule_type NOT NULL,
  jorge_percentage NUMERIC(5,2) NOT NULL,
  paula_percentage NUMERIC(5,2) NOT NULL,
  effective_from DATE,
  effective_to DATE,
  reason TEXT,
  income_snapshot JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (jorge_percentage >= 0 AND paula_percentage >= 0),
  CHECK (ABS(jorge_percentage + paula_percentage - 100) < 0.02)
);

-- Shared transactions (1:1 with transactions)
CREATE TABLE shared_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  relationship_id UUID NOT NULL REFERENCES financial_relationships(id) ON DELETE CASCADE,
  transaction_id UUID NOT NULL REFERENCES transactions(id) ON DELETE CASCADE UNIQUE,
  paid_by_user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
  total_amount NUMERIC(12,2) NOT NULL CHECK (total_amount > 0),
  split_rule_id UUID REFERENCES split_rules(id) ON DELETE SET NULL,
  rule_snapshot JSONB NOT NULL,
  created_by UUID NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Frozen allocations per shared transaction
CREATE TABLE shared_transaction_allocations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shared_transaction_id UUID NOT NULL REFERENCES shared_transactions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
  percentage NUMERIC(5,2) NOT NULL,
  amount NUMERIC(12,2) NOT NULL CHECK (amount >= 0),
  UNIQUE (shared_transaction_id, user_id)
);

-- Settlements between members
CREATE TABLE settlements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  relationship_id UUID NOT NULL REFERENCES financial_relationships(id) ON DELETE CASCADE,
  transaction_id UUID NOT NULL REFERENCES transactions(id) ON DELETE CASCADE UNIQUE,
  from_user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
  to_user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  settled_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_split_rules_relationship ON split_rules(relationship_id);
CREATE INDEX idx_shared_transactions_relationship ON shared_transactions(relationship_id);
CREATE INDEX idx_shared_transactions_paid_by ON shared_transactions(paid_by_user_id);
CREATE INDEX idx_shared_allocations_shared ON shared_transaction_allocations(shared_transaction_id);
CREATE INDEX idx_shared_allocations_user ON shared_transaction_allocations(user_id);
CREATE INDEX idx_settlements_relationship ON settlements(relationship_id);

CREATE TRIGGER shared_transactions_updated_at BEFORE UPDATE ON shared_transactions
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- RLS
ALTER TABLE split_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE shared_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE shared_transaction_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE settlements ENABLE ROW LEVEL SECURITY;

CREATE POLICY split_rules_select ON split_rules
  FOR SELECT USING (is_relationship_member(relationship_id, auth.uid()));

CREATE POLICY split_rules_insert ON split_rules
  FOR INSERT WITH CHECK (is_relationship_member(relationship_id, auth.uid()));

CREATE POLICY shared_transactions_select ON shared_transactions
  FOR SELECT USING (is_relationship_member(relationship_id, auth.uid()));

CREATE POLICY shared_allocations_select ON shared_transaction_allocations
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM shared_transactions st
      WHERE st.id = shared_transaction_allocations.shared_transaction_id
        AND is_relationship_member(st.relationship_id, auth.uid())
    )
  );

CREATE POLICY settlements_select ON settlements
  FOR SELECT USING (is_relationship_member(relationship_id, auth.uid()));

-- Allow relationship members to see shared transactions
CREATE POLICY transactions_select_shared ON transactions
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM shared_transactions st
      JOIN relationship_members rm ON rm.relationship_id = st.relationship_id
      WHERE st.transaction_id = transactions.id
        AND rm.user_id = auth.uid()
        AND rm.status = 'active'
    )
  );

CREATE POLICY transaction_legs_select_shared ON transaction_legs
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM shared_transactions st
      JOIN relationship_members rm ON rm.relationship_id = st.relationship_id
      WHERE st.transaction_id = transaction_legs.transaction_id
        AND rm.user_id = auth.uid()
        AND rm.status = 'active'
    )
  );

CREATE POLICY transaction_allocations_select_shared ON transaction_allocations
  FOR SELECT USING (
    user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM shared_transactions st
      JOIN relationship_members rm ON rm.relationship_id = st.relationship_id
      WHERE st.transaction_id = transaction_allocations.transaction_id
        AND rm.user_id = auth.uid()
        AND rm.status = 'active'
    )
  );

-- Helper: get relationship member IDs ordered by join date
CREATE OR REPLACE FUNCTION get_relationship_member_ids(p_relationship_id UUID)
RETURNS TABLE (user_id UUID, display_name TEXT)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.id, p.display_name
  FROM relationship_members rm
  JOIN profiles p ON p.id = rm.user_id
  WHERE rm.relationship_id = p_relationship_id
    AND rm.status = 'active'
  ORDER BY rm.joined_at;
$$;

-- Helper: resolve split percentages
CREATE OR REPLACE FUNCTION resolve_split_percentages(
  p_rule_type split_rule_type,
  p_jorge_pct NUMERIC DEFAULT NULL,
  p_paula_pct NUMERIC DEFAULT NULL
)
RETURNS TABLE (jorge_pct NUMERIC, paula_pct NUMERIC)
LANGUAGE plpgsql
IMMUTABLE
AS $$
BEGIN
  CASE p_rule_type
    WHEN '50_50' THEN
      RETURN QUERY SELECT 50::NUMERIC, 50::NUMERIC;
    WHEN 'proportional' THEN
      RETURN QUERY SELECT 68.62::NUMERIC, 31.38::NUMERIC;
    WHEN '100_jorge' THEN
      RETURN QUERY SELECT 100::NUMERIC, 0::NUMERIC;
    WHEN '100_paula' THEN
      RETURN QUERY SELECT 0::NUMERIC, 100::NUMERIC;
    WHEN '80_20_paula' THEN
      RETURN QUERY SELECT 20::NUMERIC, 80::NUMERIC;
    WHEN 'custom' THEN
      RETURN QUERY SELECT COALESCE(p_jorge_pct, 50), COALESCE(p_paula_pct, 50);
    ELSE
      RETURN QUERY SELECT 50::NUMERIC, 50::NUMERIC;
  END CASE;
END;
$$;

-- RPC: Create shared expense (atomic)
CREATE OR REPLACE FUNCTION create_shared_expense(
  p_relationship_id UUID,
  p_paid_by_user_id UUID,
  p_account_id UUID,
  p_amount NUMERIC,
  p_occurred_at TIMESTAMPTZ,
  p_description TEXT,
  p_rule_type split_rule_type,
  p_category_id UUID DEFAULT NULL,
  p_jorge_pct NUMERIC DEFAULT NULL,
  p_paula_pct NUMERIC DEFAULT NULL,
  p_rule_reason TEXT DEFAULT NULL,
  p_jorge_user_id UUID DEFAULT NULL,
  p_paula_user_id UUID DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tx_id UUID;
  v_shared_id UUID;
  v_jorge_id UUID;
  v_paula_id UUID;
  v_jorge_pct NUMERIC;
  v_paula_pct NUMERIC;
  v_jorge_amount NUMERIC;
  v_paula_amount NUMERIC;
  v_snapshot JSONB;
  v_members UUID[];
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF p_amount <= 0 THEN RAISE EXCEPTION 'Amount must be positive'; END IF;
  IF NOT is_relationship_member(p_relationship_id, auth.uid()) THEN
    RAISE EXCEPTION 'Not a relationship member';
  END IF;
  IF NOT is_relationship_member(p_relationship_id, p_paid_by_user_id) THEN
    RAISE EXCEPTION 'Payer is not a relationship member';
  END IF;
  IF NOT can_transact_account(p_account_id, p_paid_by_user_id) THEN
    RAISE EXCEPTION 'Payer cannot transact on account';
  END IF;

  SELECT array_agg(rm.user_id ORDER BY rm.joined_at)
  INTO v_members
  FROM relationship_members rm
  WHERE rm.relationship_id = p_relationship_id AND rm.status = 'active';

  IF array_length(v_members, 1) < 2 THEN
    RAISE EXCEPTION 'Relationship needs 2 active members';
  END IF;

  -- Resolve Jorge/Paula IDs: use provided or first two members
  v_jorge_id := COALESCE(p_jorge_user_id, v_members[1]);
  v_paula_id := COALESCE(p_paula_user_id, v_members[2]);

  SELECT rp.jorge_pct, rp.paula_pct
  INTO v_jorge_pct, v_paula_pct
  FROM resolve_split_percentages(p_rule_type, p_jorge_pct, p_paula_pct) rp;

  v_jorge_amount := ROUND(p_amount * v_jorge_pct / 100, 2);
  v_paula_amount := ROUND(p_amount - v_jorge_amount, 2);

  v_snapshot := jsonb_build_object(
    'rule_type', p_rule_type,
    'jorge_percentage', v_jorge_pct,
    'paula_percentage', v_paula_pct,
    'jorge_amount', v_jorge_amount,
    'paula_amount', v_paula_amount,
    'reason', p_rule_reason,
    'frozen_at', now()
  );

  INSERT INTO transactions (user_id, type, occurred_at, description, category_id, metadata)
  VALUES (auth.uid(), 'expense', p_occurred_at, p_description, p_category_id,
    jsonb_build_object('shared', true, 'relationship_id', p_relationship_id))
  RETURNING id INTO v_tx_id;

  INSERT INTO transaction_legs (transaction_id, account_id, leg_type, amount)
  VALUES (v_tx_id, p_account_id, 'credit', p_amount);

  INSERT INTO shared_transactions (
    relationship_id, transaction_id, paid_by_user_id,
    total_amount, rule_snapshot, created_by
  )
  VALUES (
    p_relationship_id, v_tx_id, p_paid_by_user_id,
    p_amount, v_snapshot, auth.uid()
  )
  RETURNING id INTO v_shared_id;

  INSERT INTO shared_transaction_allocations (shared_transaction_id, user_id, percentage, amount)
  VALUES
    (v_shared_id, v_jorge_id, v_jorge_pct, v_jorge_amount),
    (v_shared_id, v_paula_id, v_paula_pct, v_paula_amount);

  IF v_jorge_amount > 0 THEN
    INSERT INTO transaction_allocations (transaction_id, user_id, allocated_amount, allocation_role)
    VALUES (v_tx_id, v_jorge_id, v_jorge_amount, 'attributed');
  END IF;

  IF v_paula_amount > 0 THEN
    INSERT INTO transaction_allocations (transaction_id, user_id, allocated_amount, allocation_role)
    VALUES (v_tx_id, v_paula_id, v_paula_amount, 'attributed');
  END IF;

  RETURN v_shared_id;
END;
$$;

-- RPC: Relationship balance from viewer perspective
-- Positive = others owe you; Negative = you owe others
CREATE OR REPLACE FUNCTION get_relationship_balance(
  p_relationship_id UUID,
  p_viewer_user_id UUID
)
RETURNS NUMERIC
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_balance NUMERIC := 0;
  v_rec RECORD;
  v_set RECORD;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF NOT is_relationship_member(p_relationship_id, auth.uid()) THEN
    RAISE EXCEPTION 'Not a relationship member';
  END IF;
  IF p_viewer_user_id <> auth.uid() THEN
    RAISE EXCEPTION 'Can only query own balance view';
  END IF;

  FOR v_rec IN
    SELECT st.paid_by_user_id, sta.user_id, sta.amount
    FROM shared_transactions st
    JOIN shared_transaction_allocations sta ON sta.shared_transaction_id = st.id
    JOIN transactions t ON t.id = st.transaction_id
    WHERE st.relationship_id = p_relationship_id
      AND t.status = 'active'
  LOOP
    IF v_rec.paid_by_user_id = p_viewer_user_id AND v_rec.user_id <> p_viewer_user_id THEN
      v_balance := v_balance + v_rec.amount;
    ELSIF v_rec.user_id = p_viewer_user_id AND v_rec.paid_by_user_id <> p_viewer_user_id THEN
      v_balance := v_balance - v_rec.amount;
    END IF;
  END LOOP;

  FOR v_set IN
    SELECT s.from_user_id, s.to_user_id, s.amount
    FROM settlements s
    JOIN transactions t ON t.id = s.transaction_id
    WHERE s.relationship_id = p_relationship_id
      AND t.status = 'active'
  LOOP
    IF v_set.from_user_id = p_viewer_user_id THEN
      v_balance := v_balance + v_set.amount;
    END IF;
    IF v_set.to_user_id = p_viewer_user_id THEN
      v_balance := v_balance - v_set.amount;
    END IF;
  END LOOP;

  RETURN ROUND(v_balance, 2);
END;
$$;

-- RPC: Create settlement
CREATE OR REPLACE FUNCTION create_settlement(
  p_relationship_id UUID,
  p_from_user_id UUID,
  p_to_user_id UUID,
  p_amount NUMERIC,
  p_account_id UUID,
  p_to_account_id UUID DEFAULT NULL,
  p_settled_at TIMESTAMPTZ DEFAULT now(),
  p_description TEXT DEFAULT 'Liquidación'
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tx_id UUID;
  v_settlement_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF p_amount <= 0 THEN RAISE EXCEPTION 'Amount must be positive'; END IF;
  IF p_from_user_id = p_to_user_id THEN RAISE EXCEPTION 'Users must differ'; END IF;
  IF NOT is_relationship_member(p_relationship_id, auth.uid()) THEN
    RAISE EXCEPTION 'Not a relationship member';
  END IF;
  IF NOT can_transact_account(p_account_id, p_from_user_id) THEN
    RAISE EXCEPTION 'No permission on source account';
  END IF;

  INSERT INTO transactions (user_id, type, occurred_at, description, metadata)
  VALUES (auth.uid(), 'settlement', p_settled_at, p_description,
    jsonb_build_object('relationship_id', p_relationship_id))
  RETURNING id INTO v_tx_id;

  INSERT INTO transaction_legs (transaction_id, account_id, leg_type, amount)
  VALUES (v_tx_id, p_account_id, 'credit', p_amount);

  IF p_to_account_id IS NOT NULL AND can_transact_account(p_to_account_id, p_to_user_id) THEN
    INSERT INTO transaction_legs (transaction_id, account_id, leg_type, amount)
    VALUES (v_tx_id, p_to_account_id, 'debit', p_amount);
  END IF;

  INSERT INTO settlements (
    relationship_id, transaction_id,
    from_user_id, to_user_id, amount, settled_at
  )
  VALUES (
    p_relationship_id, v_tx_id,
    p_from_user_id, p_to_user_id, p_amount, p_settled_at
  )
  RETURNING id INTO v_settlement_id;

  RETURN v_settlement_id;
END;
$$;

-- Grants
GRANT SELECT, INSERT ON split_rules TO authenticated;
GRANT SELECT, INSERT ON shared_transactions TO authenticated;
GRANT SELECT, INSERT ON shared_transaction_allocations TO authenticated;
GRANT SELECT, INSERT ON settlements TO authenticated;
GRANT ALL ON split_rules TO service_role;
GRANT ALL ON shared_transactions TO service_role;
GRANT ALL ON shared_transaction_allocations TO service_role;
GRANT ALL ON settlements TO service_role;
GRANT EXECUTE ON FUNCTION create_shared_expense TO authenticated;
GRANT EXECUTE ON FUNCTION get_relationship_balance TO authenticated;
GRANT EXECUTE ON FUNCTION create_settlement TO authenticated;
GRANT EXECUTE ON FUNCTION get_relationship_member_ids TO authenticated;
GRANT EXECUTE ON FUNCTION resolve_split_percentages TO authenticated;
