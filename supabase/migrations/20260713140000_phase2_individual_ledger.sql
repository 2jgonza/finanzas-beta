-- Phase 2: Individual ledger

-- Enums
CREATE TYPE transaction_type AS ENUM (
  'income',
  'expense',
  'transfer',
  'reimbursement',
  'investment',
  'investment_sale',
  'settlement',
  'adjustment'
);

CREATE TYPE transaction_status AS ENUM ('active', 'deleted', 'disputed');

CREATE TYPE leg_type AS ENUM ('debit', 'credit');

CREATE TYPE category_type AS ENUM ('income', 'expense');

CREATE TYPE asset_type AS ENUM (
  'btc',
  'cold_btc',
  'rsu',
  'gold',
  'deposit',
  'receivable',
  'long_term_info'
);

-- Categories
CREATE TABLE categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category_type category_type NOT NULL,
  icon TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, name, category_type)
);

-- Assets (minimal for investments & receivables)
CREATE TABLE assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  asset_type asset_type NOT NULL,
  name TEXT NOT NULL,
  currency CHAR(3) NOT NULL DEFAULT 'EUR',
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Transactions
CREATE TABLE transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
  type transaction_type NOT NULL,
  occurred_at TIMESTAMPTZ NOT NULL,
  description TEXT NOT NULL,
  category_id UUID REFERENCES categories(id) ON DELETE SET NULL,
  status transaction_status NOT NULL DEFAULT 'active',
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Transaction legs (double-entry)
CREATE TABLE transaction_legs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id UUID NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
  account_id UUID REFERENCES accounts(id) ON DELETE RESTRICT,
  asset_id UUID REFERENCES assets(id) ON DELETE RESTRICT,
  leg_type leg_type NOT NULL,
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  currency CHAR(3) NOT NULL DEFAULT 'EUR',
  CHECK (
    (account_id IS NOT NULL AND asset_id IS NULL)
    OR (account_id IS NULL AND asset_id IS NOT NULL)
  )
);

-- Economic attribution per user (for savings)
CREATE TABLE transaction_allocations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id UUID NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
  allocated_amount NUMERIC(12,2) NOT NULL CHECK (allocated_amount >= 0),
  allocation_role TEXT NOT NULL DEFAULT 'attributed',
  UNIQUE (transaction_id, user_id, allocation_role)
);

-- Indexes
CREATE INDEX idx_categories_user ON categories(user_id);
CREATE INDEX idx_transactions_user ON transactions(user_id);
CREATE INDEX idx_transactions_occurred ON transactions(occurred_at);
CREATE INDEX idx_transactions_type ON transactions(type);
CREATE INDEX idx_transactions_status ON transactions(status);
CREATE INDEX idx_transaction_legs_tx ON transaction_legs(transaction_id);
CREATE INDEX idx_transaction_legs_account ON transaction_legs(account_id);
CREATE INDEX idx_transaction_legs_asset ON transaction_legs(asset_id);
CREATE INDEX idx_transaction_allocations_tx ON transaction_allocations(transaction_id);
CREATE INDEX idx_transaction_allocations_user ON transaction_allocations(user_id);
CREATE INDEX idx_assets_user ON assets(user_id);

-- Updated_at triggers
CREATE TRIGGER assets_updated_at BEFORE UPDATE ON assets
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER transactions_updated_at BEFORE UPDATE ON transactions
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Helper: can user transact on account
CREATE OR REPLACE FUNCTION can_transact_account(p_account_id UUID, p_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM account_members
    WHERE account_id = p_account_id
      AND user_id = p_user_id
      AND can_transact = true
  );
$$;

-- Helper: account balance from legs
CREATE OR REPLACE FUNCTION account_leg_balance(p_account_id UUID)
RETURNS NUMERIC
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(SUM(
    CASE WHEN tl.leg_type = 'debit' THEN tl.amount ELSE -tl.amount END
  ), 0)
  FROM transaction_legs tl
  JOIN transactions t ON t.id = tl.transaction_id
  WHERE tl.account_id = p_account_id
    AND t.status = 'active';
$$;

-- Update account_balances view to include transaction legs
CREATE OR REPLACE VIEW account_balances AS
SELECT
  a.id AS account_id,
  a.name,
  a.account_type,
  a.currency,
  a.is_shared,
  COALESCE(ob.amount, 0) + account_leg_balance(a.id) AS balance,
  COALESCE(ob.as_of_date, CURRENT_DATE) AS balance_as_of
FROM accounts a
LEFT JOIN opening_balances ob ON ob.account_id = a.id;

ALTER VIEW account_balances SET (security_invoker = on);

-- RLS
ALTER TABLE categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE transaction_legs ENABLE ROW LEVEL SECURITY;
ALTER TABLE transaction_allocations ENABLE ROW LEVEL SECURITY;

-- Categories policies
CREATE POLICY categories_select ON categories
  FOR SELECT USING (user_id = auth.uid());

CREATE POLICY categories_insert ON categories
  FOR INSERT WITH CHECK (user_id = auth.uid());

CREATE POLICY categories_update ON categories
  FOR UPDATE USING (user_id = auth.uid());

CREATE POLICY categories_delete ON categories
  FOR DELETE USING (user_id = auth.uid());

-- Assets policies (personal only in Phase 2)
CREATE POLICY assets_select ON assets
  FOR SELECT USING (user_id = auth.uid());

CREATE POLICY assets_insert ON assets
  FOR INSERT WITH CHECK (user_id = auth.uid());

CREATE POLICY assets_update ON assets
  FOR UPDATE USING (user_id = auth.uid());

CREATE POLICY assets_delete ON assets
  FOR DELETE USING (user_id = auth.uid());

-- Transactions policies
CREATE POLICY transactions_select ON transactions
  FOR SELECT USING (user_id = auth.uid());

CREATE POLICY transactions_insert ON transactions
  FOR INSERT WITH CHECK (user_id = auth.uid());

CREATE POLICY transactions_update ON transactions
  FOR UPDATE USING (user_id = auth.uid());

-- Legs policies (via transaction ownership)
CREATE POLICY transaction_legs_select ON transaction_legs
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM transactions t
      WHERE t.id = transaction_legs.transaction_id
        AND t.user_id = auth.uid()
    )
  );

CREATE POLICY transaction_legs_insert ON transaction_legs
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM transactions t
      WHERE t.id = transaction_legs.transaction_id
        AND t.user_id = auth.uid()
    )
  );

-- Allocations policies
CREATE POLICY transaction_allocations_select ON transaction_allocations
  FOR SELECT USING (user_id = auth.uid());

CREATE POLICY transaction_allocations_insert ON transaction_allocations
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM transactions t
      WHERE t.id = transaction_allocations.transaction_id
        AND t.user_id = auth.uid()
    )
  );

-- RPC: Create expense
CREATE OR REPLACE FUNCTION create_expense(
  p_account_id UUID,
  p_amount NUMERIC,
  p_occurred_at TIMESTAMPTZ,
  p_description TEXT,
  p_category_id UUID DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tx_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF p_amount <= 0 THEN RAISE EXCEPTION 'Amount must be positive'; END IF;
  IF NOT can_transact_account(p_account_id, auth.uid()) THEN
    RAISE EXCEPTION 'No permission on account';
  END IF;

  INSERT INTO transactions (user_id, type, occurred_at, description, category_id)
  VALUES (auth.uid(), 'expense', p_occurred_at, p_description, p_category_id)
  RETURNING id INTO v_tx_id;

  INSERT INTO transaction_legs (transaction_id, account_id, leg_type, amount)
  VALUES (v_tx_id, p_account_id, 'credit', p_amount);

  INSERT INTO transaction_allocations (transaction_id, user_id, allocated_amount, allocation_role)
  VALUES (v_tx_id, auth.uid(), p_amount, 'attributed');

  RETURN v_tx_id;
END;
$$;

-- RPC: Create income
CREATE OR REPLACE FUNCTION create_income(
  p_account_id UUID,
  p_amount NUMERIC,
  p_occurred_at TIMESTAMPTZ,
  p_description TEXT,
  p_category_id UUID DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tx_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF p_amount <= 0 THEN RAISE EXCEPTION 'Amount must be positive'; END IF;
  IF NOT can_transact_account(p_account_id, auth.uid()) THEN
    RAISE EXCEPTION 'No permission on account';
  END IF;

  INSERT INTO transactions (user_id, type, occurred_at, description, category_id)
  VALUES (auth.uid(), 'income', p_occurred_at, p_description, p_category_id)
  RETURNING id INTO v_tx_id;

  INSERT INTO transaction_legs (transaction_id, account_id, leg_type, amount)
  VALUES (v_tx_id, p_account_id, 'debit', p_amount);

  INSERT INTO transaction_allocations (transaction_id, user_id, allocated_amount, allocation_role)
  VALUES (v_tx_id, auth.uid(), p_amount, 'attributed');

  RETURN v_tx_id;
END;
$$;

-- RPC: Create transfer
CREATE OR REPLACE FUNCTION create_transfer(
  p_from_account_id UUID,
  p_to_account_id UUID,
  p_amount NUMERIC,
  p_occurred_at TIMESTAMPTZ,
  p_description TEXT DEFAULT 'Transferencia'
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tx_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF p_amount <= 0 THEN RAISE EXCEPTION 'Amount must be positive'; END IF;
  IF p_from_account_id = p_to_account_id THEN RAISE EXCEPTION 'Accounts must differ'; END IF;
  IF NOT can_transact_account(p_from_account_id, auth.uid()) THEN
    RAISE EXCEPTION 'No permission on source account';
  END IF;
  IF NOT can_transact_account(p_to_account_id, auth.uid()) THEN
    RAISE EXCEPTION 'No permission on destination account';
  END IF;

  INSERT INTO transactions (user_id, type, occurred_at, description)
  VALUES (auth.uid(), 'transfer', p_occurred_at, p_description)
  RETURNING id INTO v_tx_id;

  INSERT INTO transaction_legs (transaction_id, account_id, leg_type, amount)
  VALUES (v_tx_id, p_from_account_id, 'credit', p_amount);

  INSERT INTO transaction_legs (transaction_id, account_id, leg_type, amount)
  VALUES (v_tx_id, p_to_account_id, 'debit', p_amount);

  RETURN v_tx_id;
END;
$$;

-- RPC: Create investment
CREATE OR REPLACE FUNCTION create_investment(
  p_account_id UUID,
  p_asset_id UUID,
  p_principal NUMERIC,
  p_fee NUMERIC,
  p_occurred_at TIMESTAMPTZ,
  p_description TEXT,
  p_category_id UUID DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tx_id UUID;
  v_total NUMERIC;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF p_principal <= 0 THEN RAISE EXCEPTION 'Principal must be positive'; END IF;
  IF p_fee < 0 THEN RAISE EXCEPTION 'Fee cannot be negative'; END IF;
  IF NOT can_transact_account(p_account_id, auth.uid()) THEN
    RAISE EXCEPTION 'No permission on account';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM assets WHERE id = p_asset_id AND user_id = auth.uid()) THEN
    RAISE EXCEPTION 'Asset not found';
  END IF;

  v_total := p_principal + p_fee;

  INSERT INTO transactions (user_id, type, occurred_at, description, category_id, metadata)
  VALUES (auth.uid(), 'investment', p_occurred_at, p_description, p_category_id,
    jsonb_build_object('principal', p_principal, 'fee', p_fee))
  RETURNING id INTO v_tx_id;

  INSERT INTO transaction_legs (transaction_id, account_id, leg_type, amount)
  VALUES (v_tx_id, p_account_id, 'credit', v_total);

  INSERT INTO transaction_legs (transaction_id, asset_id, leg_type, amount)
  VALUES (v_tx_id, p_asset_id, 'debit', p_principal);

  IF p_fee > 0 THEN
    INSERT INTO transaction_allocations (transaction_id, user_id, allocated_amount, allocation_role)
    VALUES (v_tx_id, auth.uid(), p_fee, 'attributed');
  END IF;

  RETURN v_tx_id;
END;
$$;

-- RPC: Create reimbursement collection
CREATE OR REPLACE FUNCTION create_reimbursement(
  p_account_id UUID,
  p_receivable_asset_id UUID,
  p_amount NUMERIC,
  p_occurred_at TIMESTAMPTZ,
  p_description TEXT
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tx_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF p_amount <= 0 THEN RAISE EXCEPTION 'Amount must be positive'; END IF;
  IF NOT can_transact_account(p_account_id, auth.uid()) THEN
    RAISE EXCEPTION 'No permission on account';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM assets
    WHERE id = p_receivable_asset_id
      AND user_id = auth.uid()
      AND asset_type = 'receivable'
  ) THEN
    RAISE EXCEPTION 'Receivable asset not found';
  END IF;

  INSERT INTO transactions (user_id, type, occurred_at, description)
  VALUES (auth.uid(), 'reimbursement', p_occurred_at, p_description)
  RETURNING id INTO v_tx_id;

  INSERT INTO transaction_legs (transaction_id, account_id, leg_type, amount)
  VALUES (v_tx_id, p_account_id, 'debit', p_amount);

  INSERT INTO transaction_legs (transaction_id, asset_id, leg_type, amount)
  VALUES (v_tx_id, p_receivable_asset_id, 'credit', p_amount);

  RETURN v_tx_id;
END;
$$;

-- RPC: Create asset
CREATE OR REPLACE FUNCTION create_asset(
  p_name TEXT,
  p_asset_type asset_type,
  p_currency CHAR(3) DEFAULT 'EUR',
  p_metadata JSONB DEFAULT '{}'::jsonb
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_asset_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;

  INSERT INTO assets (user_id, asset_type, name, currency, metadata)
  VALUES (auth.uid(), p_asset_type, p_name, p_currency, p_metadata)
  RETURNING id INTO v_asset_id;

  RETURN v_asset_id;
END;
$$;

-- RPC: Soft delete transaction
CREATE OR REPLACE FUNCTION delete_transaction(p_transaction_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;

  UPDATE transactions
  SET status = 'deleted', updated_at = now()
  WHERE id = p_transaction_id
    AND user_id = auth.uid()
    AND status = 'active';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Transaction not found or already deleted';
  END IF;
END;
$$;

-- RPC: Update transaction (description, category, occurred_at only)
CREATE OR REPLACE FUNCTION update_transaction(
  p_transaction_id UUID,
  p_description TEXT DEFAULT NULL,
  p_category_id UUID DEFAULT NULL,
  p_occurred_at TIMESTAMPTZ DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;

  UPDATE transactions
  SET
    description = COALESCE(p_description, description),
    category_id = COALESCE(p_category_id, category_id),
    occurred_at = COALESCE(p_occurred_at, occurred_at),
    updated_at = now()
  WHERE id = p_transaction_id
    AND user_id = auth.uid()
    AND status = 'active';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Transaction not found';
  END IF;
END;
$$;

-- RPC: Monthly savings
CREATE OR REPLACE FUNCTION get_monthly_savings(
  p_user_id UUID,
  p_year INT,
  p_month INT
)
RETURNS TABLE (
  income_total NUMERIC,
  expense_total NUMERIC,
  savings NUMERIC
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF p_user_id <> auth.uid() THEN RAISE EXCEPTION 'Can only query own savings'; END IF;

  RETURN QUERY
  SELECT
    COALESCE(SUM(CASE WHEN t.type = 'income' THEN ta.allocated_amount ELSE 0 END), 0)::NUMERIC AS income_total,
    COALESCE(SUM(CASE WHEN t.type IN ('expense', 'investment') THEN ta.allocated_amount ELSE 0 END), 0)::NUMERIC AS expense_total,
    (
      COALESCE(SUM(CASE WHEN t.type = 'income' THEN ta.allocated_amount ELSE 0 END), 0)
      - COALESCE(SUM(CASE WHEN t.type IN ('expense', 'investment') THEN ta.allocated_amount ELSE 0 END), 0)
    )::NUMERIC AS savings
  FROM transactions t
  JOIN transaction_allocations ta ON ta.transaction_id = t.id AND ta.user_id = p_user_id
  WHERE t.status = 'active'
    AND t.type IN ('income', 'expense', 'investment')
    AND EXTRACT(YEAR FROM t.occurred_at AT TIME ZONE 'UTC') = p_year
    AND EXTRACT(MONTH FROM t.occurred_at AT TIME ZONE 'UTC') = p_month;
END;
$$;

-- RPC: Seed default categories for user
CREATE OR REPLACE FUNCTION seed_default_categories()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;

  INSERT INTO categories (user_id, name, category_type, icon) VALUES
    (auth.uid(), 'Nómina', 'income', '💰'),
    (auth.uid(), 'Bonus', 'income', '🎁'),
    (auth.uid(), 'Intereses', 'income', '📈'),
    (auth.uid(), 'Otros ingresos', 'income', '💵'),
    (auth.uid(), 'Alimentación', 'expense', '🛒'),
    (auth.uid(), 'Hogar', 'expense', '🏠'),
    (auth.uid(), 'Ocio', 'expense', '🎭'),
    (auth.uid(), 'Transporte', 'expense', '🚗'),
    (auth.uid(), 'Salud', 'expense', '💊'),
    (auth.uid(), 'Comisiones', 'expense', '💳'),
    (auth.uid(), 'Otros gastos', 'expense', '📦')
  ON CONFLICT (user_id, name, category_type) DO NOTHING;
END;
$$;

-- Asset balance from legs
CREATE OR REPLACE FUNCTION asset_leg_balance(p_asset_id UUID)
RETURNS NUMERIC
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(SUM(
    CASE WHEN tl.leg_type = 'debit' THEN tl.amount ELSE -tl.amount END
  ), 0)
  FROM transaction_legs tl
  JOIN transactions t ON t.id = tl.transaction_id
  WHERE tl.asset_id = p_asset_id
    AND t.status = 'active';
$$;

-- Grants for new objects
GRANT SELECT, INSERT, UPDATE, DELETE ON categories TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON assets TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON transactions TO authenticated;
GRANT SELECT, INSERT ON transaction_legs TO authenticated;
GRANT SELECT, INSERT ON transaction_allocations TO authenticated;
GRANT ALL ON categories TO service_role;
GRANT ALL ON assets TO service_role;
GRANT ALL ON transactions TO service_role;
GRANT ALL ON transaction_legs TO service_role;
GRANT ALL ON transaction_allocations TO service_role;
GRANT EXECUTE ON FUNCTION create_expense TO authenticated;
GRANT EXECUTE ON FUNCTION create_income TO authenticated;
GRANT EXECUTE ON FUNCTION create_transfer TO authenticated;
GRANT EXECUTE ON FUNCTION create_investment TO authenticated;
GRANT EXECUTE ON FUNCTION create_reimbursement TO authenticated;
GRANT EXECUTE ON FUNCTION create_asset TO authenticated;
GRANT EXECUTE ON FUNCTION delete_transaction TO authenticated;
GRANT EXECUTE ON FUNCTION update_transaction TO authenticated;
GRANT EXECUTE ON FUNCTION get_monthly_savings TO authenticated;
GRANT EXECUTE ON FUNCTION seed_default_categories TO authenticated;
GRANT EXECUTE ON FUNCTION account_leg_balance TO authenticated;
GRANT EXECUTE ON FUNCTION asset_leg_balance TO authenticated;
