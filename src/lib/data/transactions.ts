import { createClient } from '@/lib/supabase/server';
import type { Category, MonthlySavings, TransactionWithDetails } from '@/lib/types/transactions';
import { parseMonthlySavings } from '@/lib/finance/savings';
import type { AccountBalance } from '@/lib/types/database';
import type { Asset } from '@/lib/types/transactions';

export async function getUserCategories(userId: string): Promise<Category[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from('categories')
    .select('*')
    .eq('user_id', userId)
    .order('name');
  return data ?? [];
}

export async function getUserAccounts(userId: string): Promise<AccountBalance[]> {
  const supabase = await createClient();
  const { data: memberships } = await supabase
    .from('account_members')
    .select('account_id')
    .eq('user_id', userId)
    .eq('can_transact', true);

  if (!memberships?.length) return [];

  const ids = memberships.map((m) => m.account_id);
  const { data } = await supabase
    .from('account_balances')
    .select('*')
    .in('account_id', ids);
  return (data ?? []).map((a) => ({ ...a, balance: Number(a.balance) }));
}

export async function getUserAssets(userId: string): Promise<Asset[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from('assets')
    .select('*')
    .eq('user_id', userId)
    .order('name');
  return data ?? [];
}

export async function getReceivableAssets(userId: string): Promise<(Asset & { balance: number })[]> {
  const supabase = await createClient();
  const { data: assets } = await supabase
    .from('assets')
    .select('*')
    .eq('user_id', userId)
    .eq('asset_type', 'receivable');

  if (!assets?.length) return [];

  const result = [];
  for (const asset of assets) {
    const { data: balance } = await supabase.rpc('asset_leg_balance', {
      p_asset_id: asset.id,
    });
    result.push({ ...asset, balance: Number(balance ?? 0) });
  }
  return result;
}

export async function getTransactions(
  userId: string,
  limit = 50,
): Promise<TransactionWithDetails[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from('transactions')
    .select('*, category:categories(*), allocations:transaction_allocations(*), legs:transaction_legs(amount, leg_type, account_id)')
    .eq('user_id', userId)
    .eq('status', 'active')
    .order('occurred_at', { ascending: false })
    .limit(limit);

  return (data ?? []).map((t) => ({
    ...t,
    category: Array.isArray(t.category) ? t.category[0] : t.category,
    allocations: t.allocations ?? [],
    legs: t.legs ?? [],
  }));
}

export async function getTransaction(
  transactionId: string,
  userId: string,
): Promise<TransactionWithDetails | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from('transactions')
    .select('*, category:categories(*), legs:transaction_legs(*), allocations:transaction_allocations(*)')
    .eq('id', transactionId)
    .eq('user_id', userId)
    .single();

  if (!data) return null;

  return {
    ...data,
    category: Array.isArray(data.category) ? data.category[0] : data.category,
    legs: data.legs ?? [],
    allocations: data.allocations ?? [],
  };
}

export async function getMonthlySavings(
  userId: string,
  year: number,
  month: number,
): Promise<MonthlySavings> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('get_monthly_savings', {
    p_user_id: userId,
    p_year: year,
    p_month: month,
  });

  if (error || !data?.[0]) {
    return { income_total: 0, expense_total: 0, savings: 0 };
  }

  return parseMonthlySavings(data[0]);
}

export async function ensureCategories(userId: string): Promise<void> {
  const supabase = await createClient();
  const { count } = await supabase
    .from('categories')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', userId);

  if ((count ?? 0) === 0) {
    await supabase.rpc('seed_default_categories');
  }
}
