import type { SupabaseClient } from '@supabase/supabase-js';
import {
  BTC_REVOLUT_VALUE,
  BTC_COLD_COST_BASIS,
  BTC_COLD_PURCHASE_PRICE_USD,
  BTC_COLD_CURRENT_VALUE,
  BTC_COLD_UNITS,
  FIANZA_TOTAL,
  FIANZA_BREAKDOWN,
  NEXUS_SHORT_TERM,
  NEXUS_LONG_TERM,
  RSU_GRANT_ID,
  RSU_GRANT_DATE,
  RSU_TOTAL_GRANTED,
  RSU_VESTED,
  RSU_PENDING_UNITS,
  RSU_AVAILABLE_UNITS,
  RSU_AVAILABLE_VALUE,
  RSU_PENDING_VALUE,
  RSU_TOTAL_ECONOMIC,
  RSU_VESTING_CALENDAR,
} from '../src/lib/finance/wealth';

async function getOrCreateAsset(
  supabase: SupabaseClient,
  userId: string,
  name: string,
  assetType: string,
  metadata: Record<string, unknown> = {},
): Promise<string> {
  const { data: existing } = await supabase
    .from('assets')
    .select('id')
    .eq('user_id', userId)
    .eq('name', name)
    .maybeSingle();

  if (existing) return existing.id;

  const { data, error } = await supabase
    .from('assets')
    .insert({
      user_id: userId,
      asset_type: assetType,
      name,
      currency: 'EUR',
      metadata,
    })
    .select('id')
    .single();

  if (error) throw error;
  return data.id;
}

async function seedValuation(
  supabase: SupabaseClient,
  assetId: string,
  amount: number,
  source: 'manual' | 'market' | 'pending',
  notes?: string,
) {
  const { data: existing } = await supabase
    .from('asset_valuations')
    .select('id')
    .eq('asset_id', assetId)
    .limit(1);

  if (existing && existing.length > 0) return;

  await supabase.from('asset_valuations').insert({
    asset_id: assetId,
    amount,
    source,
    notes: notes ?? null,
    valued_at: new Date().toISOString().split('T')[0],
  });
}

async function seedReceivableBalance(
  supabase: SupabaseClient,
  userId: string,
  assetId: string,
  amount: number,
  description: string,
) {
  const { data: legs } = await supabase
    .from('transaction_legs')
    .select('id, transactions!inner(status)')
    .eq('asset_id', assetId);

  const activeLegs = (legs ?? []).filter((l) => {
    const tx = l.transactions as { status: string } | { status: string }[];
    const status = Array.isArray(tx) ? tx[0]?.status : tx?.status;
    return status === 'active';
  });

  if (activeLegs.length > 0) return;

  const { data: tx, error: txError } = await supabase
    .from('transactions')
    .insert({
      user_id: userId,
      type: 'adjustment',
      occurred_at: new Date().toISOString(),
      description,
      status: 'active',
      metadata: { source: 'seed', pending: true },
    })
    .select('id')
    .single();
  if (txError) throw txError;

  await supabase.from('transaction_legs').insert({
    transaction_id: tx.id,
    asset_id: assetId,
    leg_type: 'debit',
    amount,
  });
}

export async function seedWealth(
  supabase: SupabaseClient,
  jorgeId: string,
) {
  const { data: marker } = await supabase
    .from('assets')
    .select('id')
    .eq('user_id', jorgeId)
    .eq('name', 'RSUs Amazon')
    .maybeSingle();

  const alreadySeeded = Boolean(marker);

  if (!alreadySeeded) {
  // BTC Revolut
  const btcRevolutId = await getOrCreateAsset(supabase, jorgeId, 'BTC Revolut', 'btc', {
    platform: 'Revolut',
  });
  await seedValuation(supabase, btcRevolutId, BTC_REVOLUT_VALUE, 'manual', 'Valoración manual');

  // BTC cold wallet — valoración actual por mercado
  const coldBtcId = await getOrCreateAsset(supabase, jorgeId, 'BTC wallet fría', 'cold_btc', {
    cost_basis_eur: BTC_COLD_COST_BASIS,
    purchase_price_usd: BTC_COLD_PURCHASE_PRICE_USD,
    btc_units: BTC_COLD_UNITS,
  });
  await seedValuation(
    supabase,
    coldBtcId,
    BTC_COLD_CURRENT_VALUE,
    'market',
    `Valoración a spot · ${BTC_COLD_UNITS} BTC`,
  );

  // Fianza
  const fianzaId = await getOrCreateAsset(supabase, jorgeId, 'Fianza alquiler', 'deposit', {
    breakdown: FIANZA_BREAKDOWN,
    recoverable: true,
  });
  await seedValuation(supabase, fianzaId, FIANZA_TOTAL, 'manual', 'Fianza + depósito');

  // Nexus short term
  const nexusShortId = await getOrCreateAsset(supabase, jorgeId, 'Crédito Nexus', 'receivable', {
    term: 'short',
    concept: 'Crédito documentado a corto plazo',
  });
  await seedReceivableBalance(
    supabase,
    jorgeId,
    nexusShortId,
    NEXUS_SHORT_TERM,
    'Crédito Nexus corto plazo',
  );

  // Nexus long term — informational only
  const nexusLongId = await getOrCreateAsset(
    supabase,
    jorgeId,
    'Participación Nexus (largo plazo)',
    'long_term_info',
    {
      display_amount: NEXUS_LONG_TERM,
      concept: 'Participación / equity — no valorado en patrimonio neto',
    },
  );
  await seedValuation(
    supabase,
    nexusLongId,
    NEXUS_LONG_TERM,
    'manual',
    'Solo informativo',
  );

  // RSUs Amazon
  const rsuId = await getOrCreateAsset(supabase, jorgeId, 'RSUs Amazon', 'rsu', {
    grant_id: RSU_GRANT_ID,
    grant_date: RSU_GRANT_DATE,
    grant_type: 'New Hire',
    total_granted: RSU_TOTAL_GRANTED,
    vested: RSU_VESTED,
    available_units: RSU_AVAILABLE_UNITS,
    pending_units: RSU_PENDING_UNITS,
    total_economic_value: RSU_TOTAL_ECONOMIC,
  });

  await seedValuation(
    supabase,
    rsuId,
    RSU_AVAILABLE_VALUE,
    'manual',
    `${RSU_AVAILABLE_UNITS} acciones disponibles`,
  );

  const { data: existingVests } = await supabase
    .from('asset_vesting_events')
    .select('id')
    .eq('asset_id', rsuId)
    .limit(1);

  if (!existingVests?.length) {
    const values = [7562.2, 7562.2, 7562.2, 7618.21];
    await supabase.from('asset_vesting_events').insert(
      RSU_VESTING_CALENDAR.map((v, i) => ({
        asset_id: rsuId,
        vest_date: v.date,
        units: v.units,
        estimated_value: values[i],
        status: 'pending',
      })),
    );
  }
  }

  console.log(alreadySeeded ? '  Wealth assets already seeded (patched)' : '  Wealth assets seeded (BTC, fianza, Nexus, RSUs)');

  // Siempre: quitar relocation y actualizar wallet fría si había valoración pendiente
  await supabase.from('assets').delete().eq('user_id', jorgeId).eq('name', 'Relocation Amazon');

  const { data: coldAsset } = await supabase
    .from('assets')
    .select('id')
    .eq('user_id', jorgeId)
    .eq('name', 'BTC wallet fría')
    .maybeSingle();

  if (coldAsset) {
    const { data: pendingVal } = await supabase
      .from('asset_valuations')
      .select('id')
      .eq('asset_id', coldAsset.id)
      .eq('source', 'pending');

    if (pendingVal?.length) {
      await supabase.from('asset_valuations').delete().eq('asset_id', coldAsset.id).eq('source', 'pending');
    }

    const { data: marketVal } = await supabase
      .from('asset_valuations')
      .select('id')
      .eq('asset_id', coldAsset.id)
      .in('source', ['market', 'manual'])
      .limit(1);

    if (!marketVal?.length) {
      await supabase.from('asset_valuations').insert({
        asset_id: coldAsset.id,
        amount: BTC_COLD_CURRENT_VALUE,
        source: 'market',
        notes: `Valoración a spot · ${BTC_COLD_UNITS} BTC`,
        valued_at: new Date().toISOString().split('T')[0],
      });
    }
  }
}
