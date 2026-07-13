/**
 * Phase 3 acceptance tests — shared ledger cases 2-5, 9, 10
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { EXPECTED_PAULA_OWES_JORGE } from '../src/lib/finance/shared-ledger';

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

describe.sequential.skipIf(!supabaseReachable)('Phase 3 — Shared ledger', () => {
  let jorgeClient: SupabaseClient;
  let paulaClient: SupabaseClient;
  let jorgeId: string;
  let paulaId: string;
  let relationshipId: string;
  let jorgeAccountId: string;
  let paulaAccountId: string;

  beforeAll(async () => {
    const jorge = await signIn(JORGE_EMAIL);
    const paula = await signIn(PAULA_EMAIL);
    jorgeClient = jorge.client;
    paulaClient = paula.client;
    jorgeId = jorge.userId;
    paulaId = paula.userId;

    const { data: rel } = await jorgeClient
      .from('financial_relationships')
      .select('id')
      .limit(1)
      .single();
    relationshipId = rel!.id;

    const { data: jAcc } = await jorgeClient
      .from('account_balances')
      .select('account_id')
      .eq('name', 'Revolut personal')
      .single();
    jorgeAccountId = jAcc!.account_id;

    const { data: pAcc } = await paulaClient
      .from('account_balances')
      .select('account_id')
      .eq('name', 'Revolut conjunta')
      .single();
    paulaAccountId = pAcc!.account_id;
  });

  it('Case 10 — Historical ledger produces 188.29 €', async () => {
    const { data: jorgeBal } = await jorgeClient.rpc('get_relationship_balance', {
      p_relationship_id: relationshipId,
      p_viewer_user_id: jorgeId,
    });
    const { data: paulaBal } = await paulaClient.rpc('get_relationship_balance', {
      p_relationship_id: relationshipId,
      p_viewer_user_id: paulaId,
    });

    expect(Number(jorgeBal)).toBeCloseTo(EXPECTED_PAULA_OWES_JORGE, 2);
    expect(Number(paulaBal)).toBeCloseTo(-EXPECTED_PAULA_OWES_JORGE, 2);
  });

  it('Case 2 — Jorge pays 50/50: Paula owes 10', async () => {
    const before = Number((await jorgeClient.rpc('get_relationship_balance', {
      p_relationship_id: relationshipId,
      p_viewer_user_id: jorgeId,
    })).data);

    await jorgeClient.rpc('create_shared_expense', {
      p_relationship_id: relationshipId,
      p_paid_by_user_id: jorgeId,
      p_account_id: jorgeAccountId,
      p_amount: 20,
      p_occurred_at: '2026-07-14T10:00:00Z',
      p_description: 'Test 50/50',
      p_rule_type: '50_50',
      p_jorge_user_id: jorgeId,
      p_paula_user_id: paulaId,
    });

    const after = Number((await jorgeClient.rpc('get_relationship_balance', {
      p_relationship_id: relationshipId,
      p_viewer_user_id: jorgeId,
    })).data);

    expect(after - before).toBeCloseTo(10, 2);
  });

  it('Case 3 — Jorge pays proportional: Paula owes 31.38', async () => {
    const before = Number((await jorgeClient.rpc('get_relationship_balance', {
      p_relationship_id: relationshipId,
      p_viewer_user_id: jorgeId,
    })).data);

    await jorgeClient.rpc('create_shared_expense', {
      p_relationship_id: relationshipId,
      p_paid_by_user_id: jorgeId,
      p_account_id: jorgeAccountId,
      p_amount: 100,
      p_occurred_at: '2026-07-14T11:00:00Z',
      p_description: 'Test proporcional',
      p_rule_type: 'proportional',
      p_jorge_user_id: jorgeId,
      p_paula_user_id: paulaId,
    });

    const after = Number((await jorgeClient.rpc('get_relationship_balance', {
      p_relationship_id: relationshipId,
      p_viewer_user_id: jorgeId,
    })).data);

    expect(after - before).toBeCloseTo(31.38, 2);
  });

  it('Case 4 — Paula pays proportional: Jorge owes 68.62', async () => {
    const before = Number((await paulaClient.rpc('get_relationship_balance', {
      p_relationship_id: relationshipId,
      p_viewer_user_id: paulaId,
    })).data);

    await paulaClient.rpc('create_shared_expense', {
      p_relationship_id: relationshipId,
      p_paid_by_user_id: paulaId,
      p_account_id: paulaAccountId,
      p_amount: 100,
      p_occurred_at: '2026-07-14T12:00:00Z',
      p_description: 'Test Paula paga',
      p_rule_type: 'proportional',
      p_jorge_user_id: jorgeId,
      p_paula_user_id: paulaId,
    });

    const after = Number((await paulaClient.rpc('get_relationship_balance', {
      p_relationship_id: relationshipId,
      p_viewer_user_id: paulaId,
    })).data);

    expect(after - before).toBeCloseTo(68.62, 2);
  });

  it('Case 5 — Paula pays 100% Jorge expense', async () => {
    const beforeJorge = Number((await jorgeClient.rpc('get_relationship_balance', {
      p_relationship_id: relationshipId,
      p_viewer_user_id: jorgeId,
    })).data);

    await paulaClient.rpc('create_shared_expense', {
      p_relationship_id: relationshipId,
      p_paid_by_user_id: paulaId,
      p_account_id: paulaAccountId,
      p_amount: 50,
      p_occurred_at: '2026-07-14T13:00:00Z',
      p_description: 'Test 100% Jorge',
      p_rule_type: '100_jorge',
      p_jorge_user_id: jorgeId,
      p_paula_user_id: paulaId,
    });

    const afterJorge = Number((await jorgeClient.rpc('get_relationship_balance', {
      p_relationship_id: relationshipId,
      p_viewer_user_id: jorgeId,
    })).data);

    expect(afterJorge - beforeJorge).toBeCloseTo(-50, 2);
  });

  it('Case 9 — Settlement zeros balance for payer', async () => {
    const paulaBalance = Number((await paulaClient.rpc('get_relationship_balance', {
      p_relationship_id: relationshipId,
      p_viewer_user_id: paulaId,
    })).data);

    if (paulaBalance >= -0.01) return;

    const settleAmount = Math.abs(paulaBalance);

    await paulaClient.rpc('create_settlement', {
      p_relationship_id: relationshipId,
      p_from_user_id: paulaId,
      p_to_user_id: jorgeId,
      p_amount: settleAmount,
      p_account_id: paulaAccountId,
      p_settled_at: '2026-07-14T14:00:00Z',
      p_description: 'Liquidación test',
    });

    const afterPaula = Number((await paulaClient.rpc('get_relationship_balance', {
      p_relationship_id: relationshipId,
      p_viewer_user_id: paulaId,
    })).data);

    expect(afterPaula).toBeCloseTo(0, 1);
  });
});
