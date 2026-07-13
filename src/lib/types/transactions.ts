export type TransactionType =
  | 'income'
  | 'expense'
  | 'transfer'
  | 'reimbursement'
  | 'investment'
  | 'investment_sale'
  | 'settlement'
  | 'adjustment';

export type TransactionStatus = 'active' | 'deleted' | 'disputed';
export type LegType = 'debit' | 'credit';
export type CategoryType = 'income' | 'expense';
export type AssetType =
  | 'btc'
  | 'cold_btc'
  | 'rsu'
  | 'gold'
  | 'deposit'
  | 'receivable'
  | 'long_term_info';

export interface Category {
  id: string;
  user_id: string;
  name: string;
  category_type: CategoryType;
  icon: string | null;
  created_at: string;
}

export interface Asset {
  id: string;
  user_id: string;
  asset_type: AssetType;
  name: string;
  currency: string;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface Transaction {
  id: string;
  user_id: string;
  type: TransactionType;
  occurred_at: string;
  description: string;
  category_id: string | null;
  status: TransactionStatus;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface TransactionLeg {
  id: string;
  transaction_id: string;
  account_id: string | null;
  asset_id: string | null;
  leg_type: LegType;
  amount: number;
  currency: string;
}

export interface TransactionAllocation {
  id: string;
  transaction_id: string;
  user_id: string;
  allocated_amount: number;
  allocation_role: string;
}

export interface TransactionWithDetails extends Transaction {
  category?: Category | null;
  legs?: TransactionLeg[];
  allocations?: TransactionAllocation[];
}

export interface MonthlySavings {
  income_total: number;
  expense_total: number;
  savings: number;
}

export const TRANSACTION_TYPE_LABELS: Record<TransactionType, string> = {
  income: 'Ingreso',
  expense: 'Gasto',
  transfer: 'Transferencia',
  reimbursement: 'Reembolso',
  investment: 'Inversión',
  investment_sale: 'Venta inversión',
  settlement: 'Liquidación',
  adjustment: 'Ajuste',
};

export const SAVINGS_AFFECTING_TYPES: TransactionType[] = ['income', 'expense', 'investment'];
