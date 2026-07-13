/**
 * Phase 2 acceptance tests — cases 1, 6, 7, 8
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL ?? 'http://127.0.0.1:54321';
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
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

function createAuthedClient(): SupabaseClient {
  return createClient(SUPABASE_URL, ANON_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

async function signInAsJorge() {
  const client = createAuthedClient();
  const { data, error } = await client.auth.signInWithPassword({
    email: JORGE_EMAIL,
    password: DEV_PASSWORD,
  });
  if (error) throw error;

  const authed = createClient(SUPABASE_URL, ANON_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { Authorization: `Bearer ${data.session!.access_token}` } },
  });

  return { client: authed, userId: data.user!.id };
}

async function getAccountByName(client: SupabaseClient, name: string) {
  const { data } = await client
    .from('account_balances')
    .select('*')
    .eq('name', name)
    .single();
  return data;
}

async function getMonthlySavings(client: SupabaseClient, userId: string, year: number, month: number) {
  const { data } = await client.rpc('get_monthly_savings', {
    p_user_id: userId,
    p_year: year,
    p_month: month,
  });
  return data?.[0] ?? { income_total: 0, expense_total: 0, savings: 0 };
}

describe.sequential.skipIf(!supabaseReachable)('Phase 2 — Individual ledger', () => {
  let client: SupabaseClient;
  let userId: string;
  let revolutPersonalId: string;
  let revolutRemuneradaId: string;
  let sabadellId: string;
  let btcAssetId: string;

  const testMonth = 7;
  const testYear = 2026;

  beforeAll(async () => {
    const jorge = await signInAsJorge();
    client = jorge.client;
    userId = jorge.userId;

    const personal = await getAccountByName(client, 'Revolut personal');
    const remunerada = await getAccountByName(client, 'Revolut remunerada');
    const sabadell = await getAccountByName(client, 'Sabadell');

    revolutPersonalId = personal!.account_id;
    revolutRemuneradaId = remunerada!.account_id;
    sabadellId = sabadell!.account_id;

    const { data: btc } = await client
      .from('assets')
      .select('id')
      .eq('name', 'BTC Revolut')
      .single();
    btcAssetId = btc!.id;
  });

  async function createReceivableWithBalance(userId: string, amount: number) {
    const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: asset } = await admin
      .from('assets')
      .insert({
        user_id: userId,
        asset_type: 'receivable',
        name: `Test receivable ${Date.now()}`,
        currency: 'EUR',
      })
      .select('id')
      .single();

    const { data: tx } = await admin
      .from('transactions')
      .insert({
        user_id: userId,
        type: 'adjustment',
        occurred_at: new Date().toISOString(),
        description: 'Test receivable opening',
        status: 'active',
      })
      .select('id')
      .single();

    await admin.from('transaction_legs').insert({
      transaction_id: tx!.id,
      asset_id: asset!.id,
      leg_type: 'debit',
      amount,
    });

    return asset!.id as string;
  }

  it('Case 1 — Individual expense: account -10, savings -10', async () => {
    const before = await getAccountByName(client, 'Revolut personal');
    const beforeBalance = Number(before!.balance);

    const { data: txId, error } = await client.rpc('create_expense', {
      p_account_id: revolutPersonalId,
      p_amount: 10,
      p_occurred_at: '2026-07-13T10:00:00Z',
      p_description: 'Test gasto individual',
    });
    expect(error).toBeNull();
    expect(txId).toBeTruthy();

    const after = await getAccountByName(client, 'Revolut personal');
    expect(Number(after!.balance)).toBeCloseTo(beforeBalance - 10, 2);

    const savings = await getMonthlySavings(client, userId, testYear, testMonth);
    expect(Number(savings.expense_total)).toBeGreaterThanOrEqual(10);
    expect(Number(savings.savings)).toBeLessThanOrEqual(-10);
  });

  it('Case 6 — Transfer: origin -100, dest +100, savings unchanged', async () => {
    const beforeOrigin = Number((await getAccountByName(client, 'Revolut remunerada'))!.balance);
    const beforeDest = Number((await getAccountByName(client, 'Sabadell'))!.balance);
    const savingsBefore = await getMonthlySavings(client, userId, testYear, testMonth);

    const { error } = await client.rpc('create_transfer', {
      p_from_account_id: revolutRemuneradaId,
      p_to_account_id: sabadellId,
      p_amount: 100,
      p_occurred_at: '2026-07-13T11:00:00Z',
      p_description: 'Test transferencia',
    });
    expect(error).toBeNull();

    const afterOrigin = Number((await getAccountByName(client, 'Revolut remunerada'))!.balance);
    const afterDest = Number((await getAccountByName(client, 'Sabadell'))!.balance);

    expect(afterOrigin).toBeCloseTo(beforeOrigin - 100, 2);
    expect(afterDest).toBeCloseTo(beforeDest + 100, 2);

    const savingsAfter = await getMonthlySavings(client, userId, testYear, testMonth);
    expect(Number(savingsAfter.savings)).toBeCloseTo(Number(savingsBefore.savings), 2);
  });

  it('Case 7 — Investment: liquidity -505, asset +500, savings -5', async () => {
    const beforeAccount = Number((await getAccountByName(client, 'Revolut remunerada'))!.balance);
    const { data: beforeAsset } = await client.rpc('asset_leg_balance', { p_asset_id: btcAssetId });
    const savingsBefore = await getMonthlySavings(client, userId, testYear, testMonth);

    const { error } = await client.rpc('create_investment', {
      p_account_id: revolutRemuneradaId,
      p_asset_id: btcAssetId,
      p_principal: 500,
      p_fee: 5,
      p_occurred_at: '2026-07-13T12:00:00Z',
      p_description: 'Compra BTC test',
    });
    expect(error).toBeNull();

    const afterAccount = Number((await getAccountByName(client, 'Revolut remunerada'))!.balance);
    const { data: afterAsset } = await client.rpc('asset_leg_balance', { p_asset_id: btcAssetId });

    expect(afterAccount).toBeCloseTo(beforeAccount - 505, 2);
    expect(Number(afterAsset)).toBeCloseTo(Number(beforeAsset) + 500, 2);

    const savingsAfter = await getMonthlySavings(client, userId, testYear, testMonth);
    expect(Number(savingsAfter.savings)).toBeCloseTo(Number(savingsBefore.savings) - 5, 2);
    expect(Number(savingsAfter.expense_total)).toBeGreaterThanOrEqual(5);
  });

  it('Case 8 — Reimbursement: account +664.11, receivable -664.11, savings 0 impact', async () => {
    const receivableId = await createReceivableWithBalance(userId, 664.11);

    const beforeAccount = Number((await getAccountByName(client, 'Revolut remunerada'))!.balance);
    const { data: beforeReceivable } = await client.rpc('asset_leg_balance', {
      p_asset_id: receivableId,
    });
    const savingsBefore = await getMonthlySavings(client, userId, testYear, testMonth);

    expect(Number(beforeReceivable)).toBeCloseTo(664.11, 2);

    const { error } = await client.rpc('create_reimbursement', {
      p_account_id: revolutRemuneradaId,
      p_receivable_asset_id: receivableId,
      p_amount: 664.11,
      p_occurred_at: '2026-07-13T13:00:00Z',
      p_description: 'Cobro reembolso Amazon',
    });
    expect(error).toBeNull();

    const afterAccount = Number((await getAccountByName(client, 'Revolut remunerada'))!.balance);
    const { data: afterReceivable } = await client.rpc('asset_leg_balance', {
      p_asset_id: receivableId,
    });

    expect(afterAccount).toBeCloseTo(beforeAccount + 664.11, 2);
    expect(Number(afterReceivable)).toBeCloseTo(0, 2);

    const savingsAfter = await getMonthlySavings(client, userId, testYear, testMonth);
    expect(Number(savingsAfter.income_total)).toBeCloseTo(Number(savingsBefore.income_total), 2);
    expect(Number(savingsAfter.savings)).toBeCloseTo(Number(savingsBefore.savings), 2);
  });

  it('Soft delete restores account balance', async () => {
    const before = Number((await getAccountByName(client, 'Revolut personal'))!.balance);

    const { data: txId } = await client.rpc('create_expense', {
      p_account_id: revolutPersonalId,
      p_amount: 5,
      p_occurred_at: '2026-07-13T14:00:00Z',
      p_description: 'Test delete',
    });

    const afterExpense = Number((await getAccountByName(client, 'Revolut personal'))!.balance);
    expect(afterExpense).toBeCloseTo(before - 5, 2);

    await client.rpc('delete_transaction', { p_transaction_id: txId });

    const afterDelete = Number((await getAccountByName(client, 'Revolut personal'))!.balance);
    expect(afterDelete).toBeCloseTo(before, 2);
  });
});
