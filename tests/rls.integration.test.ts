/**
 * RLS integration tests — requires Supabase local running with seed data.
 * Run: npm run test:integration
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL ?? 'http://127.0.0.1:54321';
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';
const JORGE_EMAIL = 'jorgekranjcar@gmail.com';
const PAULA_EMAIL = 'paula.buleo.iranzo@gmail.com';
const DEV_PASSWORD = process.env.DEV_SEED_PASSWORD ?? 'FinanzasBeta2026!';

const hasSupabase = Boolean(ANON_KEY);

async function isSupabaseReachable(): Promise<boolean> {
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/`, {
      headers: { apikey: ANON_KEY },
    });
    return res.status < 500;
  } catch {
    return false;
  }
}

const supabaseReachable = hasSupabase ? await isSupabaseReachable() : false;

if (hasSupabase && !supabaseReachable) {
  console.warn('Supabase not reachable — RLS integration tests will be skipped');
}

function createAuthedClient(): SupabaseClient {
  return createClient(SUPABASE_URL, ANON_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

async function signIn(email: string, password: string) {
  const client = createAuthedClient();
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw error;

  const authed = createClient(SUPABASE_URL, ANON_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { Authorization: `Bearer ${data.session!.access_token}` } },
  });

  return { client: authed, userId: data.user!.id };
}

describe.skipIf(!supabaseReachable)('RLS Integration', () => {
  let jorgeClient: SupabaseClient;
  let paulaClient: SupabaseClient;
  let jorgeId: string;
  let paulaId: string;

  beforeAll(async () => {
    const jorge = await signIn(JORGE_EMAIL, DEV_PASSWORD);
    const paula = await signIn(PAULA_EMAIL, DEV_PASSWORD);
    jorgeClient = jorge.client;
    paulaClient = paula.client;
    jorgeId = jorge.userId;
    paulaId = paula.userId;
  });

  it('Jorge can see his personal accounts', async () => {
    const { data, error } = await jorgeClient
      .from('account_balances')
      .select('*');

    expect(error).toBeNull();
    expect(data!.length).toBeGreaterThanOrEqual(5);

    const names = data!.map((a) => a.name);
    expect(names).toContain('Revolut remunerada');
    expect(names).toContain('Revolut personal');
    expect(names).toContain('Edenred');
    expect(names).toContain('Revolut conjunta');
  });

  it('Paula cannot see Jorge private accounts', async () => {
    const { data, error } = await paulaClient
      .from('account_balances')
      .select('*');

    expect(error).toBeNull();
    const names = data!.map((a) => a.name);

    expect(names).not.toContain('Revolut remunerada');
    expect(names).not.toContain('Revolut personal');
    expect(names).not.toContain('Sabadell');
    expect(names).not.toContain('Edenred');
    expect(names).toContain('Revolut conjunta');
  });

  it('Both users see the accepted relationship', async () => {
    const { data: jorgeRels } = await jorgeClient
      .from('financial_relationships')
      .select('*');

    const { data: paulaRels } = await paulaClient
      .from('financial_relationships')
      .select('*');

    expect(jorgeRels!.length).toBeGreaterThanOrEqual(1);
    expect(paulaRels!.length).toBeGreaterThanOrEqual(1);
    expect(jorgeRels![0].name).toContain('Paula');
    expect(paulaRels![0].name).toContain('Jorge');
  });

  it('Jorge opening balances total equals 15249.62', async () => {
    const { data: memberships } = await jorgeClient
      .from('account_members')
      .select('account_id, ownership_percentage')
      .eq('user_id', jorgeId);

    const accountIds = memberships!.map((m) => m.account_id);
    const ownershipMap = new Map(
      memberships!.map((m) => [m.account_id, Number(m.ownership_percentage)]),
    );

    const { data: openings } = await jorgeClient
      .from('opening_balances')
      .select('account_id, amount')
      .in('account_id', accountIds);

    const total = openings!.reduce((sum, b) => {
      const ownership = ownershipMap.get(b.account_id) ?? 0;
      return sum + Number(b.amount) * (ownership / 100);
    }, 0);

    expect(Math.round(total * 100) / 100).toBe(15249.62);
  });

  it('Paula sees joint account (opening balance 464.09 before movements)', async () => {
    const { data: membership } = await paulaClient
      .from('account_members')
      .select('account_id')
      .eq('user_id', paulaId)
      .limit(1)
      .single();

    const { data: opening } = await paulaClient
      .from('opening_balances')
      .select('amount')
      .eq('account_id', membership!.account_id)
      .single();

    expect(Number(opening!.amount)).toBe(464.09);
  });

  it('Paula cannot query Jorge profile private data via accounts', async () => {
    const { data: jorgeAccounts } = await jorgeClient
      .from('accounts')
      .select('id')
      .eq('created_by', jorgeId)
      .eq('is_shared', false);

    const jorgePrivateIds = jorgeAccounts!.map((a) => a.id);

    for (const accountId of jorgePrivateIds) {
      const { data } = await paulaClient
        .from('accounts')
        .select('*')
        .eq('id', accountId);

      expect(data).toHaveLength(0);
    }
  });

  it('Both are active relationship members', async () => {
    const { data: jorgeMembership } = await jorgeClient
      .from('relationship_members')
      .select('*')
      .eq('user_id', jorgeId)
      .eq('status', 'active');

    const { data: paulaMembership } = await paulaClient
      .from('relationship_members')
      .select('*')
      .eq('user_id', paulaId)
      .eq('status', 'active');

    expect(jorgeMembership!.length).toBeGreaterThanOrEqual(1);
    expect(paulaMembership!.length).toBeGreaterThanOrEqual(1);
  });
});
