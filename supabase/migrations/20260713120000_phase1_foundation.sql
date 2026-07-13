-- Phase 1: Multi-user foundation

-- Enums
CREATE TYPE account_type AS ENUM (
  'checking',
  'savings',
  'restricted_liquidity',
  'joint'
);

CREATE TYPE access_role AS ENUM ('owner', 'member', 'viewer');

CREATE TYPE relationship_type AS ENUM ('couple', 'roommate', 'family', 'friend', 'partner', 'other');

CREATE TYPE relationship_status AS ENUM ('active', 'archived');

CREATE TYPE member_status AS ENUM ('active', 'inactive', 'removed');

CREATE TYPE invitation_status AS ENUM ('pending', 'accepted', 'declined', 'revoked');

-- Profiles
CREATE TABLE profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  display_name TEXT NOT NULL,
  default_currency CHAR(3) NOT NULL DEFAULT 'EUR',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Accounts
CREATE TABLE accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  account_type account_type NOT NULL DEFAULT 'checking',
  currency CHAR(3) NOT NULL DEFAULT 'EUR',
  is_shared BOOLEAN NOT NULL DEFAULT false,
  created_by UUID NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Account members (ownership + operational access)
CREATE TABLE account_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  access_role access_role NOT NULL DEFAULT 'member',
  ownership_percentage NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (ownership_percentage >= 0 AND ownership_percentage <= 100),
  contribution_percentage NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (contribution_percentage >= 0 AND contribution_percentage <= 100),
  can_view BOOLEAN NOT NULL DEFAULT true,
  can_transact BOOLEAN NOT NULL DEFAULT false,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (account_id, user_id)
);

-- Opening balances (single source for initial account balances)
CREATE TABLE opening_balances (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE UNIQUE,
  amount NUMERIC(12,2) NOT NULL,
  as_of_date DATE NOT NULL,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Financial relationships
CREATE TABLE financial_relationships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  relationship_type relationship_type NOT NULL DEFAULT 'couple',
  currency CHAR(3) NOT NULL DEFAULT 'EUR',
  status relationship_status NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Relationship members
CREATE TABLE relationship_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  relationship_id UUID NOT NULL REFERENCES financial_relationships(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member',
  status member_status NOT NULL DEFAULT 'active',
  permissions JSONB NOT NULL DEFAULT '{"can_invite": true, "can_settle": true}'::jsonb,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (relationship_id, user_id)
);

-- Relationship invitations
CREATE TABLE relationship_invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  relationship_id UUID NOT NULL REFERENCES financial_relationships(id) ON DELETE CASCADE,
  invited_email TEXT NOT NULL,
  invited_by UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  status invitation_status NOT NULL DEFAULT 'pending',
  token UUID NOT NULL DEFAULT gen_random_uuid() UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '7 days'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  responded_at TIMESTAMPTZ
);

-- Indexes
CREATE INDEX idx_account_members_user ON account_members(user_id);
CREATE INDEX idx_account_members_account ON account_members(account_id);
CREATE INDEX idx_relationship_members_user ON relationship_members(user_id);
CREATE INDEX idx_relationship_members_relationship ON relationship_members(relationship_id);
CREATE INDEX idx_invitations_token ON relationship_invitations(token);
CREATE INDEX idx_invitations_email ON relationship_invitations(invited_email);

-- Helper: check account membership
CREATE OR REPLACE FUNCTION is_account_member(p_account_id UUID, p_user_id UUID)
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
      AND can_view = true
  );
$$;

-- Helper: check relationship membership
CREATE OR REPLACE FUNCTION is_relationship_member(p_relationship_id UUID, p_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM relationship_members
    WHERE relationship_id = p_relationship_id
      AND user_id = p_user_id
      AND status = 'active'
  );
$$;

-- Auto-create profile on signup
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO profiles (id, email, display_name)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'display_name', split_part(NEW.email, '@', 1))
  );
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION handle_new_user();

-- Updated_at trigger
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER profiles_updated_at BEFORE UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER accounts_updated_at BEFORE UPDATE ON accounts
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER financial_relationships_updated_at BEFORE UPDATE ON financial_relationships
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- RLS
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE account_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE opening_balances ENABLE ROW LEVEL SECURITY;
ALTER TABLE financial_relationships ENABLE ROW LEVEL SECURITY;
ALTER TABLE relationship_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE relationship_invitations ENABLE ROW LEVEL SECURITY;

-- Profiles policies
CREATE POLICY profiles_select_own ON profiles
  FOR SELECT USING (id = auth.uid());

CREATE POLICY profiles_select_relationship_peers ON profiles
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM relationship_members rm1
      JOIN relationship_members rm2 ON rm1.relationship_id = rm2.relationship_id
      WHERE rm1.user_id = auth.uid()
        AND rm2.user_id = profiles.id
        AND rm1.status = 'active'
        AND rm2.status = 'active'
    )
  );

CREATE POLICY profiles_update_own ON profiles
  FOR UPDATE USING (id = auth.uid());

-- Accounts policies
CREATE POLICY accounts_select ON accounts
  FOR SELECT USING (is_account_member(id, auth.uid()));

CREATE POLICY accounts_insert ON accounts
  FOR INSERT WITH CHECK (created_by = auth.uid());

CREATE POLICY accounts_update ON accounts
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM account_members
      WHERE account_id = accounts.id
        AND user_id = auth.uid()
        AND can_transact = true
    )
  );

-- Account members policies
CREATE POLICY account_members_select ON account_members
  FOR SELECT USING (is_account_member(account_id, auth.uid()));

CREATE POLICY account_members_insert ON account_members
  FOR INSERT WITH CHECK (
    user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM account_members am
      WHERE am.account_id = account_members.account_id
        AND am.user_id = auth.uid()
        AND am.access_role = 'owner'
    )
  );

CREATE POLICY account_members_update ON account_members
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM account_members am
      WHERE am.account_id = account_members.account_id
        AND am.user_id = auth.uid()
        AND am.access_role = 'owner'
    )
  );

-- Opening balances policies
CREATE POLICY opening_balances_select ON opening_balances
  FOR SELECT USING (is_account_member(account_id, auth.uid()));

CREATE POLICY opening_balances_insert ON opening_balances
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM account_members
      WHERE account_id = opening_balances.account_id
        AND user_id = auth.uid()
        AND can_transact = true
    )
  );

-- Financial relationships policies
CREATE POLICY financial_relationships_select ON financial_relationships
  FOR SELECT USING (is_relationship_member(id, auth.uid()));

CREATE POLICY financial_relationships_insert ON financial_relationships
  FOR INSERT WITH CHECK (true);

-- Relationship members policies
CREATE POLICY relationship_members_select ON relationship_members
  FOR SELECT USING (is_relationship_member(relationship_id, auth.uid()));

CREATE POLICY relationship_members_insert ON relationship_members
  FOR INSERT WITH CHECK (
    user_id = auth.uid()
    OR is_relationship_member(relationship_id, auth.uid())
  );

CREATE POLICY relationship_members_update ON relationship_members
  FOR UPDATE USING (is_relationship_member(relationship_id, auth.uid()));

-- Invitations policies
CREATE POLICY invitations_select ON relationship_invitations
  FOR SELECT USING (
    invited_by = auth.uid()
    OR invited_email = (SELECT email FROM profiles WHERE id = auth.uid())
    OR is_relationship_member(relationship_id, auth.uid())
  );

CREATE POLICY invitations_insert ON relationship_invitations
  FOR INSERT WITH CHECK (
    invited_by = auth.uid()
    AND is_relationship_member(relationship_id, auth.uid())
  );

CREATE POLICY invitations_update ON relationship_invitations
  FOR UPDATE USING (
    invited_by = auth.uid()
    OR invited_email = (SELECT email FROM profiles WHERE id = auth.uid())
  );

-- RPC: Create relationship with creator as member
CREATE OR REPLACE FUNCTION create_financial_relationship(
  p_name TEXT,
  p_type relationship_type DEFAULT 'couple'
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_relationship_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  INSERT INTO financial_relationships (name, relationship_type)
  VALUES (p_name, p_type)
  RETURNING id INTO v_relationship_id;

  INSERT INTO relationship_members (relationship_id, user_id, role, status)
  VALUES (v_relationship_id, auth.uid(), 'member', 'active');

  RETURN v_relationship_id;
END;
$$;

-- RPC: Accept invitation
CREATE OR REPLACE FUNCTION accept_invitation(p_token UUID)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_invitation relationship_invitations%ROWTYPE;
  v_user_email TEXT;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT email INTO v_user_email FROM profiles WHERE id = auth.uid();

  SELECT * INTO v_invitation
  FROM relationship_invitations
  WHERE token = p_token
    AND status = 'pending'
    AND expires_at > now();

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invitation not found or expired';
  END IF;

  IF lower(v_invitation.invited_email) <> lower(v_user_email) THEN
    RAISE EXCEPTION 'Invitation email does not match';
  END IF;

  UPDATE relationship_invitations
  SET status = 'accepted', responded_at = now()
  WHERE id = v_invitation.id;

  INSERT INTO relationship_members (relationship_id, user_id, role, status)
  VALUES (v_invitation.relationship_id, auth.uid(), 'member', 'active')
  ON CONFLICT (relationship_id, user_id) DO UPDATE
  SET status = 'active', joined_at = now();

  RETURN v_invitation.relationship_id;
END;
$$;

-- RPC: Create account with creator as owner member
CREATE OR REPLACE FUNCTION create_account_with_member(
  p_name TEXT,
  p_account_type account_type DEFAULT 'checking',
  p_is_shared BOOLEAN DEFAULT false,
  p_ownership_percentage NUMERIC DEFAULT 100
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_account_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  INSERT INTO accounts (name, account_type, is_shared, created_by)
  VALUES (p_name, p_account_type, p_is_shared, auth.uid())
  RETURNING id INTO v_account_id;

  INSERT INTO account_members (
    account_id, user_id, access_role,
    ownership_percentage, contribution_percentage,
    can_view, can_transact
  )
  VALUES (
    v_account_id, auth.uid(), 'owner',
    p_ownership_percentage, p_ownership_percentage,
    true, true
  );

  RETURN v_account_id;
END;
$$;

-- RPC: Add member to shared account
CREATE OR REPLACE FUNCTION add_account_member(
  p_account_id UUID,
  p_user_id UUID,
  p_access_role access_role DEFAULT 'member',
  p_ownership_percentage NUMERIC DEFAULT 0,
  p_can_view BOOLEAN DEFAULT true,
  p_can_transact BOOLEAN DEFAULT true
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_member_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM account_members
    WHERE account_id = p_account_id
      AND user_id = auth.uid()
      AND access_role = 'owner'
  ) THEN
    RAISE EXCEPTION 'Only account owners can add members';
  END IF;

  INSERT INTO account_members (
    account_id, user_id, access_role,
    ownership_percentage, contribution_percentage,
    can_view, can_transact
  )
  VALUES (
    p_account_id, p_user_id, p_access_role,
    p_ownership_percentage, p_ownership_percentage,
    p_can_view, p_can_transact
  )
  RETURNING id INTO v_member_id;

  RETURN v_member_id;
END;
$$;

-- RPC: Set opening balance
CREATE OR REPLACE FUNCTION set_opening_balance(
  p_account_id UUID,
  p_amount NUMERIC,
  p_as_of_date DATE,
  p_note TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_balance_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM account_members
    WHERE account_id = p_account_id
      AND user_id = auth.uid()
      AND can_transact = true
  ) THEN
    RAISE EXCEPTION 'No permission to set opening balance';
  END IF;

  INSERT INTO opening_balances (account_id, amount, as_of_date, note)
  VALUES (p_account_id, p_amount, p_as_of_date, p_note)
  ON CONFLICT (account_id) DO UPDATE
  SET amount = EXCLUDED.amount, as_of_date = EXCLUDED.as_of_date, note = EXCLUDED.note
  RETURNING id INTO v_balance_id;

  RETURN v_balance_id;
END;
$$;

-- View: account balances (opening only in Phase 1)
CREATE OR REPLACE VIEW account_balances AS
SELECT
  a.id AS account_id,
  a.name,
  a.account_type,
  a.currency,
  a.is_shared,
  COALESCE(ob.amount, 0) AS balance,
  ob.as_of_date AS balance_as_of
FROM accounts a
LEFT JOIN opening_balances ob ON ob.account_id = a.id;

GRANT SELECT ON account_balances TO authenticated;

-- View uses invoker's permissions (RLS on underlying tables applies)
ALTER VIEW account_balances SET (security_invoker = on);

-- Grants for service_role (admin/seed operations)
GRANT USAGE ON SCHEMA public TO service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO service_role;

-- Grants for authenticated and anon roles (API access with RLS)
GRANT USAGE ON SCHEMA public TO authenticated, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO anon;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO authenticated;
