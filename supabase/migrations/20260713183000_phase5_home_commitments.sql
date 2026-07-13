-- Skip relocation in net worth; Phase 5 commitments & goals

CREATE TYPE commitment_frequency AS ENUM ('monthly', 'quarterly', 'yearly', 'once');
CREATE TYPE commitment_status AS ENUM ('active', 'cancelled', 'paid');

CREATE TABLE commitments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  relationship_id UUID REFERENCES financial_relationships(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  amount NUMERIC(12,2),
  frequency commitment_frequency NOT NULL DEFAULT 'monthly',
  next_due_date DATE,
  status commitment_status NOT NULL DEFAULT 'active',
  is_variable BOOLEAN NOT NULL DEFAULT false,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (user_id IS NOT NULL OR relationship_id IS NOT NULL)
);

CREATE TABLE goals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  target_amount NUMERIC(12,2) NOT NULL CHECK (target_amount > 0),
  target_type TEXT NOT NULL DEFAULT 'liquidity',
  currency CHAR(3) NOT NULL DEFAULT 'EUR',
  created_by UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  is_shared BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE goal_members (
  goal_id UUID NOT NULL REFERENCES goals(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  contribution_target NUMERIC(12,2),
  PRIMARY KEY (goal_id, user_id)
);

CREATE INDEX idx_commitments_user ON commitments(user_id, status);
CREATE INDEX idx_commitments_relationship ON commitments(relationship_id, status);
CREATE INDEX idx_commitments_due ON commitments(next_due_date) WHERE status = 'active';
CREATE INDEX idx_goals_created_by ON goals(created_by);

ALTER TABLE commitments ENABLE ROW LEVEL SECURITY;
ALTER TABLE goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE goal_members ENABLE ROW LEVEL SECURITY;

CREATE POLICY commitments_select ON commitments
  FOR SELECT USING (
    (user_id = auth.uid())
    OR (relationship_id IS NOT NULL AND is_relationship_member(relationship_id, auth.uid()))
  );

CREATE POLICY commitments_insert ON commitments
  FOR INSERT WITH CHECK (
    (user_id = auth.uid())
    OR (relationship_id IS NOT NULL AND is_relationship_member(relationship_id, auth.uid()))
  );

CREATE POLICY commitments_update ON commitments
  FOR UPDATE USING (
    (user_id = auth.uid())
    OR (relationship_id IS NOT NULL AND is_relationship_member(relationship_id, auth.uid()))
  );

CREATE POLICY goals_select ON goals
  FOR SELECT USING (
    created_by = auth.uid()
    OR EXISTS (
      SELECT 1 FROM goal_members gm
      WHERE gm.goal_id = goals.id AND gm.user_id = auth.uid()
    )
  );

CREATE POLICY goals_insert ON goals
  FOR INSERT WITH CHECK (created_by = auth.uid());

CREATE POLICY goal_members_select ON goal_members
  FOR SELECT USING (user_id = auth.uid());

CREATE POLICY goal_members_insert ON goal_members
  FOR INSERT WITH CHECK (
    EXISTS (SELECT 1 FROM goals g WHERE g.id = goal_id AND g.created_by = auth.uid())
  );

GRANT SELECT, INSERT, UPDATE ON commitments TO authenticated;
GRANT SELECT, INSERT ON goals TO authenticated;
GRANT SELECT, INSERT ON goal_members TO authenticated;
GRANT ALL ON commitments TO service_role;
GRANT ALL ON goals TO service_role;
GRANT ALL ON goal_members TO service_role;

-- Liquidity: free accounts by ownership (excludes restricted_liquidity)
CREATE OR REPLACE FUNCTION get_liquidity_total(p_user_id UUID DEFAULT auth.uid())
RETURNS NUMERIC
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(SUM(
    (COALESCE(ob.amount, 0) + account_leg_balance(a.id))
    * (am.ownership_percentage / 100)
  ), 0)
  FROM account_members am
  JOIN accounts a ON a.id = am.account_id
  LEFT JOIN opening_balances ob ON ob.account_id = a.id
  WHERE am.user_id = p_user_id
    AND am.can_view = true
    AND a.account_type <> 'restricted_liquidity';
$$;

-- Upcoming commitments (next 30 days) with known amounts
CREATE OR REPLACE FUNCTION get_commitment_pressure(p_user_id UUID DEFAULT auth.uid())
RETURNS NUMERIC
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(SUM(c.amount), 0)
  FROM commitments c
  WHERE c.status = 'active'
    AND c.amount IS NOT NULL
    AND c.next_due_date IS NOT NULL
    AND c.next_due_date <= (CURRENT_DATE + INTERVAL '30 days')
    AND (
      c.user_id = p_user_id
      OR (c.relationship_id IS NOT NULL AND is_relationship_member(c.relationship_id, p_user_id))
    );
$$;

CREATE OR REPLACE FUNCTION get_disponible_real(p_user_id UUID DEFAULT auth.uid())
RETURNS NUMERIC
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT ROUND(
    get_liquidity_total(p_user_id) - get_commitment_pressure(p_user_id),
    2
  );
$$;

CREATE OR REPLACE FUNCTION get_home_summary(p_user_id UUID DEFAULT auth.uid())
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_nw JSONB;
  v_liquidity NUMERIC;
  v_disponible NUMERIC;
  v_commitments JSONB;
  v_goals JSONB;
BEGIN
  IF p_user_id IS NULL THEN RAISE EXCEPTION 'User id required'; END IF;
  IF auth.uid() IS NOT NULL AND p_user_id <> auth.uid() THEN
    RAISE EXCEPTION 'Cannot view another user home summary';
  END IF;

  v_nw := get_net_worth(p_user_id);
  v_liquidity := get_liquidity_total(p_user_id);
  v_disponible := get_disponible_real(p_user_id);

  SELECT COALESCE(jsonb_agg(row_to_json(c.*) ORDER BY c.next_due_date NULLS LAST), '[]'::jsonb)
  INTO v_commitments
  FROM (
    SELECT id, name, amount, frequency, next_due_date, is_variable, notes,
      CASE WHEN relationship_id IS NOT NULL THEN 'shared' ELSE 'personal' END AS scope
    FROM commitments c
    WHERE c.status = 'active'
      AND (
        c.user_id = p_user_id
        OR (c.relationship_id IS NOT NULL AND is_relationship_member(c.relationship_id, p_user_id))
      )
      AND (c.next_due_date IS NULL OR c.next_due_date <= (CURRENT_DATE + INTERVAL '60 days'))
    ORDER BY c.next_due_date NULLS LAST
    LIMIT 8
  ) c;

  SELECT COALESCE(jsonb_agg(row_to_json(g.*)), '[]'::jsonb)
  INTO v_goals
  FROM (
    SELECT g.id, g.name, g.target_amount, g.target_type, g.is_shared,
      gm.contribution_target
    FROM goals g
    LEFT JOIN goal_members gm ON gm.goal_id = g.id AND gm.user_id = p_user_id
    WHERE g.created_by = p_user_id
       OR gm.user_id = p_user_id
    ORDER BY g.created_at
  ) g;

  RETURN jsonb_build_object(
    'net_worth', v_nw,
    'liquidity_total', ROUND(v_liquidity, 2),
    'disponible_real', v_disponible,
    'commitment_pressure', get_commitment_pressure(p_user_id),
    'upcoming_commitments', v_commitments,
    'goals', v_goals
  );
END;
$$;

-- Exclude relocation from net worth display entirely
CREATE OR REPLACE FUNCTION get_net_worth(p_user_id UUID DEFAULT auth.uid())
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_accounts NUMERIC := 0;
  v_valued_assets NUMERIC := 0;
  v_receivables NUMERIC := 0;
  v_relationship_favor NUMERIC := 0;
  v_debts NUMERIC := 0;
  v_projected_rsu NUMERIC := 0;
  v_current NUMERIC;
  v_projected NUMERIC;
  v_items JSONB := '[]'::jsonb;
  v_excluded JSONB := '[]'::jsonb;
  v_asset RECORD;
  v_val NUMERIC;
  v_recv NUMERIC;
  v_rel RECORD;
  v_bal NUMERIC;
BEGIN
  IF p_user_id IS NULL THEN RAISE EXCEPTION 'User id required'; END IF;
  IF auth.uid() IS NOT NULL AND p_user_id <> auth.uid() THEN
    RAISE EXCEPTION 'Cannot view another user net worth';
  END IF;

  SELECT COALESCE(SUM(
    (COALESCE(ob.amount, 0) + account_leg_balance(a.id))
    * (am.ownership_percentage / 100)
  ), 0)
  INTO v_accounts
  FROM account_members am
  JOIN accounts a ON a.id = am.account_id
  LEFT JOIN opening_balances ob ON ob.account_id = a.id
  WHERE am.user_id = p_user_id AND am.can_view = true;

  FOR v_asset IN
    SELECT a.id, a.name, a.asset_type, a.metadata
    FROM assets a
    WHERE a.user_id = p_user_id
    ORDER BY a.name
  LOOP
    IF v_asset.metadata->>'type' = 'relocation_compensation' THEN
      CONTINUE;
    END IF;

    IF v_asset.asset_type = 'long_term_info' THEN
      v_val := latest_asset_valuation(v_asset.id);
      IF v_val IS NULL THEN
        v_val := COALESCE((v_asset.metadata->>'display_amount')::NUMERIC, 0);
      END IF;
      v_excluded := v_excluded || jsonb_build_object(
        'asset_id', v_asset.id,
        'name', v_asset.name,
        'asset_type', v_asset.asset_type,
        'amount', v_val,
        'reason', 'informational_only'
      );
      CONTINUE;
    END IF;

    IF v_asset.asset_type = 'receivable' THEN
      v_recv := asset_leg_balance(v_asset.id);
      IF v_recv > 0 THEN
        v_receivables := v_receivables + v_recv;
        v_items := v_items || jsonb_build_object(
          'asset_id', v_asset.id,
          'name', v_asset.name,
          'asset_type', v_asset.asset_type,
          'amount', v_recv,
          'category', 'receivable'
        );
      END IF;
      CONTINUE;
    END IF;

    IF v_asset.asset_type = 'rsu' THEN
      v_val := latest_asset_valuation(v_asset.id);
      IF v_val IS NOT NULL AND v_val > 0 THEN
        v_valued_assets := v_valued_assets + v_val;
        v_items := v_items || jsonb_build_object(
          'asset_id', v_asset.id,
          'name', v_asset.name,
          'asset_type', v_asset.asset_type,
          'amount', v_val,
          'category', 'rsu_available'
        );
      END IF;

      SELECT COALESCE(SUM(estimated_value), 0)
      INTO v_bal
      FROM asset_vesting_events
      WHERE asset_id = v_asset.id AND status = 'pending';

      v_projected_rsu := v_projected_rsu + v_bal;
      CONTINUE;
    END IF;

    v_val := latest_asset_valuation(v_asset.id);

    IF v_val IS NULL THEN
      CONTINUE;
    END IF;

    v_valued_assets := v_valued_assets + v_val;
    v_items := v_items || jsonb_build_object(
      'asset_id', v_asset.id,
      'name', v_asset.name,
      'asset_type', v_asset.asset_type,
      'amount', v_val,
      'category', CASE
        WHEN v_asset.asset_type IN ('btc', 'cold_btc') THEN 'crypto'
        WHEN v_asset.asset_type = 'deposit' THEN 'deposit'
        ELSE 'other'
      END
    );
  END LOOP;

  FOR v_rel IN
    SELECT rm.relationship_id
    FROM relationship_members rm
    WHERE rm.user_id = p_user_id AND rm.status = 'active'
  LOOP
    v_bal := get_relationship_balance(v_rel.relationship_id, p_user_id);
    IF v_bal > 0.01 THEN
      v_relationship_favor := v_relationship_favor + v_bal;
    ELSIF v_bal < -0.01 THEN
      v_debts := v_debts + ABS(v_bal);
    END IF;
  END LOOP;

  IF v_relationship_favor > 0 THEN
    v_items := v_items || jsonb_build_object(
      'name', 'Saldo relacional a favor',
      'asset_type', 'relationship',
      'amount', v_relationship_favor,
      'category', 'relationship'
    );
  END IF;

  v_current := ROUND(v_accounts + v_valued_assets + v_receivables + v_relationship_favor - v_debts, 2);
  v_projected := ROUND(v_current + v_projected_rsu, 2);

  RETURN jsonb_build_object(
    'current_total', v_current,
    'projected_total', v_projected,
    'projected_additional', ROUND(v_projected_rsu, 2),
    'accounts_total', ROUND(v_accounts, 2),
    'valued_assets_total', ROUND(v_valued_assets, 2),
    'receivables_total', ROUND(v_receivables, 2),
    'relationship_favor', ROUND(v_relationship_favor, 2),
    'debts_total', ROUND(v_debts, 2),
    'rsu_available', (
      SELECT COALESCE(latest_asset_valuation(a.id), 0)
      FROM assets a WHERE a.user_id = p_user_id AND a.asset_type = 'rsu' LIMIT 1
    ),
    'rsu_projected', ROUND(v_projected_rsu, 2),
    'line_items', v_items,
    'excluded_items', v_excluded
  );
END;
$$;

GRANT EXECUTE ON FUNCTION get_liquidity_total TO authenticated;
GRANT EXECUTE ON FUNCTION get_commitment_pressure TO authenticated;
GRANT EXECUTE ON FUNCTION get_disponible_real TO authenticated;
GRANT EXECUTE ON FUNCTION get_home_summary TO authenticated;
