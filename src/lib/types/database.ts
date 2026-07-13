export type AccountType = 'checking' | 'savings' | 'restricted_liquidity' | 'joint';
export type AccessRole = 'owner' | 'member' | 'viewer';
export type RelationshipType = 'couple' | 'roommate' | 'family' | 'friend' | 'partner' | 'other';
export type RelationshipStatus = 'active' | 'archived';
export type MemberStatus = 'active' | 'inactive' | 'removed';
export type InvitationStatus = 'pending' | 'accepted' | 'declined' | 'revoked';

export interface Profile {
  id: string;
  email: string;
  display_name: string;
  default_currency: string;
  created_at: string;
  updated_at: string;
}

export interface Account {
  id: string;
  name: string;
  account_type: AccountType;
  currency: string;
  is_shared: boolean;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface AccountMember {
  id: string;
  account_id: string;
  user_id: string;
  access_role: AccessRole;
  ownership_percentage: number;
  contribution_percentage: number;
  can_view: boolean;
  can_transact: boolean;
  joined_at: string;
}

export interface OpeningBalance {
  id: string;
  account_id: string;
  amount: number;
  as_of_date: string;
  note: string | null;
  created_at: string;
}

export interface FinancialRelationship {
  id: string;
  name: string;
  relationship_type: RelationshipType;
  currency: string;
  status: RelationshipStatus;
  created_at: string;
  updated_at: string;
}

export interface RelationshipMember {
  id: string;
  relationship_id: string;
  user_id: string;
  role: string;
  status: MemberStatus;
  permissions: Record<string, boolean>;
  joined_at: string;
}

export interface RelationshipInvitation {
  id: string;
  relationship_id: string;
  invited_email: string;
  invited_by: string;
  status: InvitationStatus;
  token: string;
  expires_at: string;
  created_at: string;
  responded_at: string | null;
}

export interface AccountBalance {
  account_id: string;
  name: string;
  account_type: AccountType;
  currency: string;
  is_shared: boolean;
  balance: number;
  balance_as_of: string | null;
}

export interface AccountWithOwnership extends AccountBalance {
  ownership_percentage: number;
  personal_balance: number;
}
