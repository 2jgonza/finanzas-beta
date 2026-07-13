import { parseNetWorth, type NetWorth } from '@/lib/types/wealth';

export interface Commitment {
  id: string;
  name: string;
  amount: number | null;
  frequency: string;
  next_due_date: string | null;
  is_variable: boolean;
  notes: string | null;
  scope: 'personal' | 'shared';
}

export interface Goal {
  id: string;
  name: string;
  target_amount: number;
  target_type: string;
  is_shared: boolean;
  contribution_target: number | null;
}

export interface HomeSummary {
  netWorth: NetWorth;
  liquidityTotal: number;
  disponibleReal: number;
  commitmentPressure: number;
  upcomingCommitments: Commitment[];
  goals: Goal[];
}

export function parseHomeSummary(raw: Record<string, unknown>): HomeSummary {
  return {
    netWorth: parseNetWorth((raw.net_worth ?? {}) as Record<string, unknown>),
    liquidityTotal: Number(raw.liquidity_total ?? 0),
    disponibleReal: Number(raw.disponible_real ?? 0),
    commitmentPressure: Number(raw.commitment_pressure ?? 0),
    upcomingCommitments: ((raw.upcoming_commitments as Commitment[]) ?? []).map((c) => ({
      ...c,
      amount: c.amount != null ? Number(c.amount) : null,
    })),
    goals: ((raw.goals as Goal[]) ?? []).map((g) => ({
      ...g,
      target_amount: Number(g.target_amount),
      contribution_target: g.contribution_target != null ? Number(g.contribution_target) : null,
    })),
  };
}
