-- Phase 4: Patrimonio — valuations, vesting, net worth

CREATE TYPE valuation_source AS ENUM ('manual', 'market', 'pending');

CREATE TABLE asset_valuations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_id UUID NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
  valued_at DATE NOT NULL DEFAULT CURRENT_DATE,
  amount NUMERIC(12,2) NOT NULL,
  source valuation_source NOT NULL DEFAULT 'manual',
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE asset_vesting_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_id UUID NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
  vest_date DATE NOT NULL,
  units INTEGER NOT NULL CHECK (units > 0),
  estimated_value NUMERIC(12,2),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'vested')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_asset_valuations_asset ON asset_valuations(asset_id, valued_at DESC);
CREATE INDEX idx_asset_vesting_asset ON asset_vesting_events(asset_id, vest_date);

ALTER TABLE asset_valuations ENABLE ROW LEVEL SECURITY;
ALTER TABLE asset_vesting_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY asset_valuations_select ON asset_valuations
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM assets a WHERE a.id = asset_id AND a.user_id = auth.uid())
  );

CREATE POLICY asset_valuations_insert ON asset_valuations
  FOR INSERT WITH CHECK (
    EXISTS (SELECT 1 FROM assets a WHERE a.id = asset_id AND a.user_id = auth.uid())
  );

CREATE POLICY asset_valuations_update ON asset_valuations
  FOR UPDATE USING (
    EXISTS (SELECT 1 FROM assets a WHERE a.id = asset_id AND a.user_id = auth.uid())
  );

CREATE POLICY asset_vesting_select ON asset_vesting_events
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM assets a WHERE a.id = asset_id AND a.user_id = auth.uid())
  );

CREATE POLICY asset_vesting_insert ON asset_vesting_events
  FOR INSERT WITH CHECK (
    EXISTS (SELECT 1 FROM assets a WHERE a.id = asset_id AND a.user_id = auth.uid())
  );

-- Latest non-pending valuation for an asset
CREATE OR REPLACE FUNCTION latest_asset_valuation(p_asset_id UUID)
RETURNS NUMERIC
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT av.amount
  FROM asset_valuations av
  WHERE av.asset_id = p_asset_id
    AND av.source <> 'pending'
  ORDER BY av.valued_at DESC, av.created_at DESC
  LIMIT 1;
$$;

-- Net worth breakdown for viewer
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
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'User id required';
  END IF;
  IF auth.uid() IS NOT NULL AND p_user_id <> auth.uid() THEN
    RAISE EXCEPTION 'Cannot view another user net worth';
  END IF;

  -- Accounts by ownership
  SELECT COALESCE(SUM(
    (COALESCE(ob.amount, 0) + account_leg_balance(a.id))
    * (am.ownership_percentage / 100)
  ), 0)
  INTO v_accounts
  FROM account_members am
  JOIN accounts a ON a.id = am.account_id
  LEFT JOIN opening_balances ob ON ob.account_id = a.id
  WHERE am.user_id = p_user_id AND am.can_view = true;

  -- Assets
  FOR v_asset IN
    SELECT a.id, a.name, a.asset_type, a.metadata
    FROM assets a
    WHERE a.user_id = p_user_id
    ORDER BY a.name
  LOOP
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

    -- BTC, deposit, cold_btc, gold, etc.
    v_val := latest_asset_valuation(v_asset.id);

    IF v_val IS NULL THEN
      IF v_asset.asset_type = 'cold_btc' THEN
        v_excluded := v_excluded || jsonb_build_object(
          'asset_id', v_asset.id,
          'name', v_asset.name,
          'asset_type', v_asset.asset_type,
          'amount', NULL,
          'reason', 'pending_valuation',
          'note', COALESCE(v_asset.metadata->>'cost_basis_note', 'Valoración pendiente')
        );
      END IF;
      CONTINUE;
    END IF;

    IF EXISTS (
      SELECT 1 FROM asset_valuations av
      WHERE av.asset_id = v_asset.id AND av.source = 'pending'
      ORDER BY av.valued_at DESC LIMIT 1
    ) AND NOT EXISTS (
      SELECT 1 FROM asset_valuations av
      WHERE av.asset_id = v_asset.id AND av.source <> 'pending'
    ) THEN
      v_excluded := v_excluded || jsonb_build_object(
        'asset_id', v_asset.id,
        'name', v_asset.name,
        'asset_type', v_asset.asset_type,
        'amount', NULL,
        'reason', 'pending_valuation'
      );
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

  -- Relationship balance in favor (positive = others owe viewer)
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

CREATE OR REPLACE FUNCTION upsert_asset_valuation(
  p_asset_id UUID,
  p_amount NUMERIC,
  p_source valuation_source DEFAULT 'manual',
  p_valued_at DATE DEFAULT CURRENT_DATE,
  p_notes TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF NOT EXISTS (SELECT 1 FROM assets WHERE id = p_asset_id AND user_id = auth.uid()) THEN
    RAISE EXCEPTION 'Asset not found';
  END IF;

  INSERT INTO asset_valuations (asset_id, valued_at, amount, source, notes)
  VALUES (p_asset_id, p_valued_at, p_amount, p_source, p_notes)
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

GRANT SELECT, INSERT, UPDATE ON asset_valuations TO authenticated;
GRANT SELECT, INSERT ON asset_vesting_events TO authenticated;
GRANT ALL ON asset_valuations TO service_role;
GRANT ALL ON asset_vesting_events TO service_role;
GRANT EXECUTE ON FUNCTION latest_asset_valuation TO authenticated;
GRANT EXECUTE ON FUNCTION get_net_worth TO authenticated;
GRANT EXECUTE ON FUNCTION upsert_asset_valuation TO authenticated;
