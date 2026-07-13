export interface NetWorthLineItem {
  asset_id?: string;
  name: string;
  asset_type: string;
  amount: number;
  category?: string;
}

export interface NetWorthExcludedItem {
  asset_id: string;
  name: string;
  asset_type: string;
  amount: number | null;
  reason: string;
  note?: string;
}

export interface NetWorth {
  current_total: number;
  projected_total: number;
  projected_additional: number;
  accounts_total: number;
  valued_assets_total: number;
  receivables_total: number;
  relationship_favor: number;
  debts_total: number;
  rsu_available: number;
  rsu_projected: number;
  line_items: NetWorthLineItem[];
  excluded_items: NetWorthExcludedItem[];
}

export interface AssetValuation {
  id: string;
  asset_id: string;
  valued_at: string;
  amount: number;
  source: 'manual' | 'market' | 'pending';
  notes: string | null;
}

export interface VestingEvent {
  id: string;
  asset_id: string;
  vest_date: string;
  units: number;
  estimated_value: number | null;
  status: 'pending' | 'vested';
}

export interface AssetWithDetails {
  id: string;
  user_id: string;
  asset_type: string;
  name: string;
  currency: string;
  metadata: Record<string, unknown>;
  created_at: string;
  current_valuation: number | null;
  valuation_source: string | null;
  ledger_balance: number | null;
  valuations: AssetValuation[];
  vesting_events: VestingEvent[];
}

export function parseNetWorth(raw: Record<string, unknown>): NetWorth {
  return {
    current_total: Number(raw.current_total ?? 0),
    projected_total: Number(raw.projected_total ?? 0),
    projected_additional: Number(raw.projected_additional ?? 0),
    accounts_total: Number(raw.accounts_total ?? 0),
    valued_assets_total: Number(raw.valued_assets_total ?? 0),
    receivables_total: Number(raw.receivables_total ?? 0),
    relationship_favor: Number(raw.relationship_favor ?? 0),
    debts_total: Number(raw.debts_total ?? 0),
    rsu_available: Number(raw.rsu_available ?? 0),
    rsu_projected: Number(raw.rsu_projected ?? 0),
    line_items: ((raw.line_items as NetWorthLineItem[]) ?? []).map((i) => ({
      ...i,
      amount: Number(i.amount),
    })),
    excluded_items: ((raw.excluded_items as NetWorthExcludedItem[]) ?? []).map((i) => ({
      ...i,
      amount: i.amount != null ? Number(i.amount) : null,
    })),
  };
}
