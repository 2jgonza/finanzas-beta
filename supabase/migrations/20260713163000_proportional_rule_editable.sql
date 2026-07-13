-- Allow updating the vigente proportional split rule

CREATE OR REPLACE FUNCTION update_proportional_rule(
  p_relationship_id UUID,
  p_jorge_percentage NUMERIC,
  p_paula_percentage NUMERIC,
  p_income_snapshot JSONB DEFAULT NULL,
  p_reason TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rule_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF NOT is_relationship_member(p_relationship_id, auth.uid()) THEN
    RAISE EXCEPTION 'Not a relationship member';
  END IF;
  IF ABS(p_jorge_percentage + p_paula_percentage - 100) > 0.02 THEN
    RAISE EXCEPTION 'Percentages must sum to 100';
  END IF;

  UPDATE split_rules
  SET
    jorge_percentage = p_jorge_percentage,
    paula_percentage = p_paula_percentage,
    income_snapshot = COALESCE(p_income_snapshot, income_snapshot),
    reason = COALESCE(p_reason, reason)
  WHERE relationship_id = p_relationship_id
    AND rule_type = 'proportional'
  RETURNING id INTO v_rule_id;

  IF NOT FOUND THEN
    INSERT INTO split_rules (
      relationship_id, rule_type,
      jorge_percentage, paula_percentage,
      income_snapshot, reason
    )
    VALUES (
      p_relationship_id, 'proportional',
      p_jorge_percentage, p_paula_percentage,
      COALESCE(p_income_snapshot, '{}'::jsonb),
      p_reason
    )
    RETURNING id INTO v_rule_id;
  END IF;

  RETURN v_rule_id;
END;
$$;

CREATE OR REPLACE FUNCTION get_proportional_rule(p_relationship_id UUID)
RETURNS TABLE (
  jorge_percentage NUMERIC,
  paula_percentage NUMERIC,
  income_snapshot JSONB,
  reason TEXT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF NOT is_relationship_member(p_relationship_id, auth.uid()) THEN
    RAISE EXCEPTION 'Not a relationship member';
  END IF;

  RETURN QUERY
  SELECT sr.jorge_percentage, sr.paula_percentage, sr.income_snapshot, sr.reason
  FROM split_rules sr
  WHERE sr.relationship_id = p_relationship_id
    AND sr.rule_type = 'proportional'
  ORDER BY sr.created_at DESC
  LIMIT 1;
END;
$$;

-- Update create_shared_expense to use DB proportional rule when type = proportional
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
  v_db_jorge NUMERIC;
  v_db_paula NUMERIC;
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

  v_jorge_id := COALESCE(p_jorge_user_id, v_members[1]);
  v_paula_id := COALESCE(p_paula_user_id, v_members[2]);

  IF p_rule_type = 'proportional' AND p_jorge_pct IS NULL THEN
    SELECT sr.jorge_percentage, sr.paula_percentage
    INTO v_db_jorge, v_db_paula
    FROM split_rules sr
    WHERE sr.relationship_id = p_relationship_id AND sr.rule_type = 'proportional'
    ORDER BY sr.created_at DESC
    LIMIT 1;

    IF FOUND THEN
      v_jorge_pct := v_db_jorge;
      v_paula_pct := v_db_paula;
    END IF;
  END IF;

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

GRANT EXECUTE ON FUNCTION update_proportional_rule TO authenticated;
GRANT EXECUTE ON FUNCTION get_proportional_rule TO authenticated;
