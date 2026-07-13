'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import {
  createExpenseSchema,
  createIncomeSchema,
  createTransferSchema,
  createInvestmentSchema,
  createReimbursementSchema,
  updateTransactionSchema,
} from '@/lib/schemas/transaction';

export type ActionResult<T = string> =
  | { success: true; data: T }
  | { success: false; error: string };

async function getAuthedClient() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('No autenticado');
  return { supabase, user };
}

export async function createExpense(
  input: unknown,
): Promise<ActionResult> {
  const parsed = createExpenseSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? 'Datos inválidos' };
  }

  const { supabase } = await getAuthedClient();
  const { data, error } = await supabase.rpc('create_expense', {
    p_account_id: parsed.data.accountId,
    p_amount: parsed.data.amount,
    p_occurred_at: parsed.data.occurredAt,
    p_description: parsed.data.description,
    p_category_id: parsed.data.categoryId ?? null,
  });

  if (error) return { success: false, error: error.message };

  revalidatePath('/home');
  revalidatePath('/movements');
  return { success: true, data: data as string };
}

export async function createIncome(
  input: unknown,
): Promise<ActionResult> {
  const parsed = createIncomeSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? 'Datos inválidos' };
  }

  const { supabase } = await getAuthedClient();
  const { data, error } = await supabase.rpc('create_income', {
    p_account_id: parsed.data.accountId,
    p_amount: parsed.data.amount,
    p_occurred_at: parsed.data.occurredAt,
    p_description: parsed.data.description,
    p_category_id: parsed.data.categoryId ?? null,
  });

  if (error) return { success: false, error: error.message };

  revalidatePath('/home');
  revalidatePath('/movements');
  return { success: true, data: data as string };
}

export async function createTransfer(
  input: unknown,
): Promise<ActionResult> {
  const parsed = createTransferSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? 'Datos inválidos' };
  }

  const { supabase } = await getAuthedClient();
  const { data, error } = await supabase.rpc('create_transfer', {
    p_from_account_id: parsed.data.fromAccountId,
    p_to_account_id: parsed.data.toAccountId,
    p_amount: parsed.data.amount,
    p_occurred_at: parsed.data.occurredAt,
    p_description: parsed.data.description,
  });

  if (error) return { success: false, error: error.message };

  revalidatePath('/home');
  revalidatePath('/movements');
  return { success: true, data: data as string };
}

export async function createInvestment(
  input: unknown,
): Promise<ActionResult> {
  const parsed = createInvestmentSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? 'Datos inválidos' };
  }

  const { supabase } = await getAuthedClient();
  const { data, error } = await supabase.rpc('create_investment', {
    p_account_id: parsed.data.accountId,
    p_asset_id: parsed.data.assetId,
    p_principal: parsed.data.principal,
    p_fee: parsed.data.fee,
    p_occurred_at: parsed.data.occurredAt,
    p_description: parsed.data.description,
    p_category_id: parsed.data.categoryId ?? null,
  });

  if (error) return { success: false, error: error.message };

  revalidatePath('/home');
  revalidatePath('/movements');
  return { success: true, data: data as string };
}

export async function createReimbursement(
  input: unknown,
): Promise<ActionResult> {
  const parsed = createReimbursementSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? 'Datos inválidos' };
  }

  const { supabase } = await getAuthedClient();
  const { data, error } = await supabase.rpc('create_reimbursement', {
    p_account_id: parsed.data.accountId,
    p_receivable_asset_id: parsed.data.receivableAssetId,
    p_amount: parsed.data.amount,
    p_occurred_at: parsed.data.occurredAt,
    p_description: parsed.data.description,
  });

  if (error) return { success: false, error: error.message };

  revalidatePath('/home');
  revalidatePath('/movements');
  return { success: true, data: data as string };
}

export async function deleteTransaction(
  transactionId: string,
): Promise<ActionResult> {
  const { supabase } = await getAuthedClient();
  const { error } = await supabase.rpc('delete_transaction', {
    p_transaction_id: transactionId,
  });

  if (error) return { success: false, error: error.message };

  revalidatePath('/home');
  revalidatePath('/movements');
  return { success: true, data: transactionId };
}

export async function updateTransaction(
  input: unknown,
): Promise<ActionResult> {
  const parsed = updateTransactionSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? 'Datos inválidos' };
  }

  const { supabase } = await getAuthedClient();
  const { error } = await supabase.rpc('update_transaction', {
    p_transaction_id: parsed.data.transactionId,
    p_description: parsed.data.description ?? null,
    p_category_id: parsed.data.categoryId ?? null,
    p_occurred_at: parsed.data.occurredAt ?? null,
  });

  if (error) return { success: false, error: error.message };

  revalidatePath('/home');
  revalidatePath('/movements');
  revalidatePath(`/movements/${parsed.data.transactionId}`);
  return { success: true, data: parsed.data.transactionId };
}

export async function createAsset(
  name: string,
  assetType: string,
  metadata?: Record<string, unknown>,
): Promise<ActionResult> {
  const { supabase } = await getAuthedClient();
  const { data, error } = await supabase.rpc('create_asset', {
    p_name: name,
    p_asset_type: assetType,
    p_metadata: metadata ?? {},
  });

  if (error) return { success: false, error: error.message };
  return { success: true, data: data as string };
}

export async function seedDefaultCategories(): Promise<ActionResult> {
  const { supabase } = await getAuthedClient();
  const { error } = await supabase.rpc('seed_default_categories');
  if (error) return { success: false, error: error.message };
  return { success: true, data: 'ok' };
}
