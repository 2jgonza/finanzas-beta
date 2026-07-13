'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import {
  createSharedExpenseSchema,
  createSettlementSchema,
  updateProportionalRuleSchema,
} from '@/lib/schemas/shared';

export type ActionResult<T = string> =
  | { success: true; data: T }
  | { success: false; error: string };

export async function createSharedExpense(
  input: unknown,
): Promise<ActionResult> {
  const parsed = createSharedExpenseSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? 'Datos inválidos' };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('create_shared_expense', {
    p_relationship_id: parsed.data.relationshipId,
    p_paid_by_user_id: parsed.data.paidByUserId,
    p_account_id: parsed.data.accountId,
    p_amount: parsed.data.amount,
    p_occurred_at: parsed.data.occurredAt,
    p_description: parsed.data.description,
    p_rule_type: parsed.data.ruleType,
    p_category_id: parsed.data.categoryId ?? null,
    p_jorge_pct: parsed.data.jorgePct ?? null,
    p_paula_pct: parsed.data.paulaPct ?? null,
    p_rule_reason: parsed.data.ruleReason ?? null,
    p_jorge_user_id: parsed.data.jorgeUserId,
    p_paula_user_id: parsed.data.paulaUserId,
  });

  if (error) return { success: false, error: error.message };

  revalidatePath('/home');
  revalidatePath('/shared');
  revalidatePath('/movements');
  return { success: true, data: data as string };
}

export async function updateProportionalRule(
  input: unknown,
): Promise<ActionResult> {
  const parsed = updateProportionalRuleSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? 'Datos inválidos' };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('update_proportional_rule', {
    p_relationship_id: parsed.data.relationshipId,
    p_jorge_percentage: parsed.data.jorgePercentage,
    p_paula_percentage: parsed.data.paulaPercentage,
    p_reason: parsed.data.reason ?? null,
  });

  if (error) return { success: false, error: error.message };

  revalidatePath('/shared');
  revalidatePath('/add');
  return { success: true, data: data as string };
}

export async function createSettlement(
  input: unknown,
): Promise<ActionResult> {
  const parsed = createSettlementSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? 'Datos inválidos' };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('create_settlement', {
    p_relationship_id: parsed.data.relationshipId,
    p_from_user_id: parsed.data.fromUserId,
    p_to_user_id: parsed.data.toUserId,
    p_amount: parsed.data.amount,
    p_account_id: parsed.data.accountId,
    p_to_account_id: parsed.data.toAccountId ?? null,
    p_settled_at: parsed.data.settledAt,
    p_description: parsed.data.description ?? 'Liquidación',
  });

  if (error) return { success: false, error: error.message };

  revalidatePath('/home');
  revalidatePath('/shared');
  return { success: true, data: data as string };
}
