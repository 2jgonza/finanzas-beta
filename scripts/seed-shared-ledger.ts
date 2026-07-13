import { createClient } from '@supabase/supabase-js';
import {
  HISTORICAL_LEDGER,
  PROPORTIONAL_JORGE,
  PROPORTIONAL_PAULA,
  type SharedLedgerEntry,
} from '../src/lib/finance/shared-ledger';

function resolveSplit(entry: SharedLedgerEntry) {
  switch (entry.ruleType) {
    case '50_50':
      return { jorgePct: 50, paulaPct: 50, ruleType: '50_50' as const };
    case '100_paula':
    case '100_paula_paula_pays':
      return { jorgePct: 0, paulaPct: 100, ruleType: '100_paula' as const };
    case '80_20_paula':
      return { jorgePct: 20, paulaPct: 80, ruleType: '80_20_paula' as const };
    case 'proportional':
      return { jorgePct: PROPORTIONAL_JORGE, paulaPct: PROPORTIONAL_PAULA, ruleType: 'proportional' as const };
    default:
      return { jorgePct: 50, paulaPct: 50, ruleType: '50_50' as const };
  }
}

export async function seedSharedLedger(
  supabase: ReturnType<typeof createClient>,
  opts: {
    relationshipId: string;
    jorgeId: string;
    paulaId: string;
    jorgeAccountId: string;
    paulaAccountId: string;
  },
) {
  const { relationshipId, jorgeId, paulaId, jorgeAccountId, paulaAccountId } = opts;

  const { data: existing } = await supabase
    .from('shared_transactions')
    .select('id')
    .eq('relationship_id', relationshipId)
    .limit(1);

  if (existing && existing.length > 0) {
    console.log('  Shared ledger already seeded');
    return;
  }

  await supabase.from('split_rules').insert({
    relationship_id: relationshipId,
    rule_type: 'proportional',
    jorge_percentage: PROPORTIONAL_JORGE,
    paula_percentage: PROPORTIONAL_PAULA,
    effective_from: '2026-06-01',
    effective_to: '2026-08-31',
    reason: 'Proporción congelada por ingresos históricos',
    income_snapshot: {
      jorge: { nomina: 3019.81, edenred: 200, total: 3219.81 },
      paula: { despacho: 1356.72, complemento: 45.78, nexus: 70, total: 1472.5 },
    },
  });

  for (const entry of HISTORICAL_LEDGER) {
    const split = resolveSplit(entry);
    const paidById = entry.paidBy === 'jorge' ? jorgeId : paulaId;
    const accountId = entry.paidBy === 'jorge' ? jorgeAccountId : paulaAccountId;
    const creatorId = paidById;

    let jorgeAmount: number;
    let paulaAmount: number;

    if (entry.jorgeAmount !== undefined && entry.paulaAmount !== undefined) {
      jorgeAmount = entry.jorgeAmount;
      paulaAmount = entry.paulaAmount;
    } else {
      jorgeAmount = Math.round(entry.amount * split.jorgePct) / 100;
      paulaAmount = Math.round((entry.amount - jorgeAmount) * 100) / 100;
    }

    const snapshot = {
      rule_type: split.ruleType,
      jorge_percentage: split.jorgePct,
      paula_percentage: split.paulaPct,
      jorge_amount: jorgeAmount,
      paula_amount: paulaAmount,
      reason: entry.reason ?? null,
      frozen_at: new Date().toISOString(),
    };

    const { data: tx, error: txError } = await supabase
      .from('transactions')
      .insert({
        user_id: creatorId,
        type: 'expense',
        occurred_at: `${entry.date}T12:00:00Z`,
        description: entry.description,
        status: 'active',
        metadata: { shared: true, relationship_id: relationshipId, seeded: true },
      })
      .select('id')
      .single();

    if (txError) throw txError;

    await supabase.from('transaction_legs').insert({
      transaction_id: tx.id,
      account_id: accountId,
      leg_type: 'credit',
      amount: entry.amount,
    });

    const { data: shared, error: sharedError } = await supabase
      .from('shared_transactions')
      .insert({
        relationship_id: relationshipId,
        transaction_id: tx.id,
        paid_by_user_id: paidById,
        total_amount: entry.amount,
        rule_snapshot: snapshot,
        created_by: creatorId,
      })
      .select('id')
      .single();

    if (sharedError) throw sharedError;

    await supabase.from('shared_transaction_allocations').insert([
      { shared_transaction_id: shared.id, user_id: jorgeId, percentage: split.jorgePct, amount: jorgeAmount },
      { shared_transaction_id: shared.id, user_id: paulaId, percentage: split.paulaPct, amount: paulaAmount },
    ]);

    const allocations = [];
    if (jorgeAmount > 0) {
      allocations.push({
        transaction_id: tx.id,
        user_id: jorgeId,
        allocated_amount: jorgeAmount,
        allocation_role: 'attributed',
      });
    }
    if (paulaAmount > 0) {
      allocations.push({
        transaction_id: tx.id,
        user_id: paulaId,
        allocated_amount: paulaAmount,
        allocation_role: 'attributed',
      });
    }
    if (allocations.length > 0) {
      await supabase.from('transaction_allocations').insert(allocations);
    }
  }

  console.log(`  Seeded ${HISTORICAL_LEDGER.length} shared transactions`);
}
