/**
 * Phase 4 acceptance tests — wealth cases 11, 12
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  RSU_AVAILABLE_VALUE,
  RSU_PENDING_VALUE,
} from '../src/lib/finance/wealth';

const SUPABASE_URL = process.env.SUPABASE_URL ?? 'http://127.0.0.1:54321';
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';
const JORGE_EMAIL = 'jorgekranjcar@gmail.com';
const PAULA_EMAIL = 'paula.buleo.iranzo@gmail.com';
const DEV_PASSWORD = process.env.DEV_SEED_PASSWORD ?? 'FinanzasBeta2026!';

async function isSupabaseReachable(): Promise<boolean> {
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/`, { headers: { apikey: ANON_KEY } });
    return res.status < 500;
  } catch {
    return false;
  }
}

const supabaseReachable = Boolean(ANON_KEY) && (await isSupabaseReachable());

function createAuthedClient(): SupabaseClient {
  return createClient(SUPABASE_URL, ANON_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

async function signIn(email: string) {
  const client = createAuthedClient();
  const { data, error } = await client.auth.signInWithPassword({ email, password: DEV_PASSWORD });
  if (error) throw error;
  const authed = createClient(SUPABASE_URL, ANON_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { Authorization: `Bearer ${data.session!.access_token}` } },
  });
  return { client: authed, userId: data.user!.id };
}

describe.sequential.skipIf(!supabaseReachable)('Phase 4 — Patrimonio', () => {
  let jorgeClient: SupabaseClient;
  let paulaClient: SupabaseClient;
  let jorgeId: string;

  beforeAll(async () => {
    const jorge = await signIn(JORGE_EMAIL);
    const paula = await signIn(PAULA_EMAIL);
    jorgeClient = jorge.client;
    paulaClient = paula.client;
    jorgeId = jorge.userId;
  });

  it('Case 11 — RSUs: 3.868,70 € actual + 30.304,81 € projected, no double count', async () => {
    const { data, error } = await jorgeClient.rpc('get_net_worth', {
      p_user_id: jorgeId,
    });
    expect(error).toBeNull();
    expect(data).toBeTruthy();

    const nw = data as Record<string, number>;
    expect(Number(nw.rsu_available)).toBeCloseTo(RSU_AVAILABLE_VALUE, 2);
    expect(Number(nw.rsu_projected)).toBeCloseTo(RSU_PENDING_VALUE, 2);
    expect(Number(nw.projected_additional)).toBeCloseTo(RSU_PENDING_VALUE, 2);

    const current = Number(nw.current_total);
    const projected = Number(nw.projected_total);
    expect(projected - current).toBeCloseTo(RSU_PENDING_VALUE, 1);
  });

  it('Case 12 — Paula cannot see Jorge assets (BTC, RSUs)', async () => {
    const { data: jorgeAssets } = await jorgeClient
      .from('assets')
      .select('id, name, asset_type')
      .eq('user_id', jorgeId);

    expect(jorgeAssets?.some((a) => a.asset_type === 'btc')).toBe(true);
    expect(jorgeAssets?.some((a) => a.asset_type === 'rsu')).toBe(true);

    const jorgeBtcId = jorgeAssets!.find((a) => a.asset_type === 'btc')!.id;
    const jorgeRsuId = jorgeAssets!.find((a) => a.asset_type === 'rsu')!.id;

    const { data: paulaAllAssets } = await paulaClient.from('assets').select('id');
    const paulaIds = new Set((paulaAllAssets ?? []).map((a) => a.id));
    expect(paulaIds.has(jorgeBtcId)).toBe(false);
    expect(paulaIds.has(jorgeRsuId)).toBe(false);

    const { data: paulaBtc } = await paulaClient
      .from('assets')
      .select('id')
      .eq('id', jorgeBtcId);
    expect(paulaBtc).toEqual([]);

    const { data: paulaValuations } = await paulaClient
      .from('asset_valuations')
      .select('id')
      .eq('asset_id', jorgeRsuId);
    expect(paulaValuations ?? []).toEqual([]);
  });
});
