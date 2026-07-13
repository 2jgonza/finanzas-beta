/**
 * Phase 5 — Home summary
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL ?? 'http://127.0.0.1:54321';
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';
const JORGE_EMAIL = 'jorgekranjcar@gmail.com';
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

async function signIn(email: string) {
  const client = createClient(SUPABASE_URL, ANON_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data, error } = await client.auth.signInWithPassword({ email, password: DEV_PASSWORD });
  if (error) throw error;
  const authed = createClient(SUPABASE_URL, ANON_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { Authorization: `Bearer ${data.session!.access_token}` } },
  });
  return { client: authed, userId: data.user!.id };
}

describe.sequential.skipIf(!supabaseReachable)('Phase 5 — Home', () => {
  let client: SupabaseClient;
  let userId: string;

  beforeAll(async () => {
    const auth = await signIn(JORGE_EMAIL);
    client = auth.client;
    userId = auth.userId;
  });

  it('get_home_summary returns net worth, liquidity and commitments', async () => {
    const { data, error } = await client.rpc('get_home_summary', { p_user_id: userId });
    expect(error).toBeNull();
    expect(data).toBeTruthy();

    const summary = data as Record<string, unknown>;
    const nw = summary.net_worth as Record<string, number>;
    expect(Number(nw.current_total)).toBeGreaterThan(20000);
    expect(Number(summary.liquidity_total)).toBeGreaterThan(10000);
    expect(Number(nw.rsu_available)).toBeCloseTo(3868.7, 0);

    const commitments = summary.upcoming_commitments as { name: string }[];
    expect(commitments.some((c) => c.name === 'Alquiler')).toBe(true);

    const goals = summary.goals as { target_amount: number }[];
    expect(goals.some((g) => Number(g.target_amount) === 25000)).toBe(true);
  });

  it('net worth includes cold BTC market valuation', async () => {
    const { data } = await client.rpc('get_net_worth', { p_user_id: userId });
    const items = (data as { line_items: { name: string }[] }).line_items;
    expect(items.some((i) => i.name === 'BTC wallet fría')).toBe(true);

    const excluded = (data as { excluded_items: { name: string }[] }).excluded_items;
    expect(excluded.some((i) => i.name === 'Relocation Amazon')).toBe(false);
  });
});
