export type SplitRuleType =
  | '50_50'
  | 'proportional'
  | '100_jorge'
  | '100_paula'
  | '80_20_paula'
  | 'custom'
  | 'temporal';

export interface SplitRule {
  id: string;
  relationship_id: string;
  rule_type: SplitRuleType;
  jorge_percentage: number;
  paula_percentage: number;
  effective_from: string | null;
  effective_to: string | null;
  reason: string | null;
  income_snapshot: Record<string, unknown> | null;
  created_at: string;
}

export interface SharedTransaction {
  id: string;
  relationship_id: string;
  transaction_id: string;
  paid_by_user_id: string;
  total_amount: number;
  split_rule_id: string | null;
  rule_snapshot: RuleSnapshot;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface RuleSnapshot {
  rule_type: string;
  jorge_percentage: number;
  paula_percentage: number;
  jorge_amount: number;
  paula_amount: number;
  reason?: string | null;
  frozen_at?: string;
}

export interface SharedTransactionAllocation {
  id: string;
  shared_transaction_id: string;
  user_id: string;
  percentage: number;
  amount: number;
}

export interface Settlement {
  id: string;
  relationship_id: string;
  transaction_id: string;
  from_user_id: string;
  to_user_id: string;
  amount: number;
  settled_at: string;
  created_at: string;
}

export interface SharedTransactionWithDetails extends SharedTransaction {
  transaction?: {
    id: string;
    description: string;
    occurred_at: string;
    status: string;
  };
  allocations?: SharedTransactionAllocation[];
  paid_by_name?: string;
}

export interface RelationshipMemberInfo {
  user_id: string;
  display_name: string;
}

export interface RelationshipWithBalance {
  id: string;
  name: string;
  balance: number;
  other_member_name: string;
}
