import { createClient } from '@/lib/supabase/server';
import type { Asset } from '@/lib/types/transactions';
import type { AssetWithDetails, NetWorth, VestingEvent, AssetValuation } from '@/lib/types/wealth';
import { parseNetWorth } from '@/lib/types/wealth';

export async function getNetWorth(userId: string): Promise<NetWorth> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('get_net_worth', { p_user_id: userId });
  if (error || !data) {
    return parseNetWorth({});
  }
  return parseNetWorth(data as Record<string, unknown>);
}

export async function getUserAssetsWithSummary(userId: string): Promise<Asset[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from('assets')
    .select('*')
    .eq('user_id', userId)
    .order('name');
  return data ?? [];
}

export async function getAssetDetail(
  userId: string,
  assetId: string,
): Promise<AssetWithDetails | null> {
  const supabase = await createClient();

  const { data: asset } = await supabase
    .from('assets')
    .select('*')
    .eq('id', assetId)
    .eq('user_id', userId)
    .maybeSingle();

  if (!asset) return null;

  const [{ data: valuations }, { data: vesting }] = await Promise.all([
    supabase
      .from('asset_valuations')
      .select('*')
      .eq('asset_id', assetId)
      .order('valued_at', { ascending: false }),
    supabase
      .from('asset_vesting_events')
      .select('*')
      .eq('asset_id', assetId)
      .order('vest_date', { ascending: true }),
  ]);

  let ledgerBalance: number | null = null;
  if (asset.asset_type === 'receivable') {
    const { data: bal } = await supabase.rpc('asset_leg_balance', { p_asset_id: assetId });
    ledgerBalance = Number(bal ?? 0);
  }

  const latestNonPending = (valuations ?? []).find((v) => v.source !== 'pending');
  const latestAny = valuations?.[0];

  return {
    ...asset,
    metadata: (asset.metadata ?? {}) as Record<string, unknown>,
    current_valuation: latestNonPending
      ? Number(latestNonPending.amount)
      : latestAny?.source === 'pending'
        ? null
        : latestAny
          ? Number(latestAny.amount)
          : null,
    valuation_source: latestAny?.source ?? null,
    ledger_balance: ledgerBalance,
    valuations: (valuations ?? []).map((v) => ({
      ...v,
      amount: Number(v.amount),
    })) as AssetValuation[],
    vesting_events: (vesting ?? []).map((v) => ({
      ...v,
      units: Number(v.units),
      estimated_value: v.estimated_value != null ? Number(v.estimated_value) : null,
    })) as VestingEvent[],
  };
}
