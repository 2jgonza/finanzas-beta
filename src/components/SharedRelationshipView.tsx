'use client';

import Link from 'next/link';
import { formatCurrency } from '@/lib/finance/accounts';
import { formatBalanceMessage } from '@/lib/finance/shared-display';
import { formatTransactionDate } from '@/lib/finance/transaction-display';
import type { RelationshipWithBalance, SharedTransactionWithDetails, SplitRule } from '@/lib/types/shared';
import { EditProportionalRule } from '@/components/EditProportionalRule';
import { SettlementForm } from '@/components/SettlementForm';

interface SharedRelationshipViewProps {
  relationship: RelationshipWithBalance;
  transactions: SharedTransactionWithDetails[];
  rules: SplitRule[];
  currentUserId: string;
  jorgeUserId: string;
  paulaUserId: string;
  userAccounts: { account_id: string; name: string }[];
  proportionalRule: { jorge: number; paula: number; reason: string | null };
}

export function SharedRelationshipView({
  relationship,
  transactions,
  rules,
  currentUserId,
  jorgeUserId,
  paulaUserId,
  userAccounts,
  proportionalRule,
}: SharedRelationshipViewProps) {
  const balanceMsg = formatBalanceMessage(relationship.balance, relationship.other_member_name);
  const otherUserId = currentUserId === jorgeUserId ? paulaUserId : jorgeUserId;

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
        <h1 className="text-xl font-semibold text-stone-900">{relationship.name}</h1>
        <p className={`mt-3 text-2xl font-bold ${balanceMsg.className}`}>
          {balanceMsg.text}
        </p>
      </section>

      {Math.abs(relationship.balance) > 0.01 && (
        <SettlementForm
          relationshipId={relationship.id}
          currentUserId={currentUserId}
          otherUserId={otherUserId}
          balance={relationship.balance}
          otherName={relationship.other_member_name}
          accounts={userAccounts}
        />
      )}

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-stone-500">
            Historial compartido
          </h2>
          <Link href="/add" className="text-sm font-medium text-emerald-600">
            + Añadir
          </Link>
        </div>
        {transactions.length === 0 ? (
          <p className="text-sm text-stone-500">Sin gastos compartidos</p>
        ) : (
          <div className="space-y-2">
            {transactions.map((st) => (
              <SharedTransactionRow
                key={st.id}
                st={st}
                currentUserId={currentUserId}
                jorgeUserId={jorgeUserId}
              />
            ))}
          </div>
        )}
      </section>

      <EditProportionalRule
        relationshipId={relationship.id}
        jorgePct={proportionalRule.jorge}
        paulaPct={proportionalRule.paula}
        reason={proportionalRule.reason}
      />

      {rules.filter((r) => r.rule_type !== 'proportional').length > 0 && (
        <section>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-stone-500">
            Reglas
          </h2>
          <div className="space-y-2">
            {rules.filter((r) => r.rule_type !== 'proportional').map((rule) => (
              <div key={rule.id} className="rounded-xl border border-stone-200 bg-white p-4 text-sm">
                <p className="font-medium capitalize">{rule.rule_type.replace(/_/g, ' ')}</p>
                <p className="text-stone-500">
                  Jorge {rule.jorge_percentage}% · Paula {rule.paula_percentage}%
                </p>
                {rule.reason && <p className="mt-1 text-xs text-stone-400">{rule.reason}</p>}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function SharedTransactionRow({
  st,
  currentUserId,
  jorgeUserId,
}: {
  st: SharedTransactionWithDetails;
  currentUserId: string;
  jorgeUserId: string;
}) {
  const snapshot = st.rule_snapshot;
  const myAllocation = st.allocations?.find((a) => a.user_id === currentUserId);
  const isPayer = st.paid_by_user_id === currentUserId;
  const jorgeAlloc = st.allocations?.find((a) => a.user_id === jorgeUserId);

  let debtNote = '';
  if (isPayer && myAllocation) {
    const otherAlloc = st.allocations?.find((a) => a.user_id !== currentUserId);
    if (otherAlloc && Number(otherAlloc.amount) > 0) {
      debtNote = `Te deben ${formatCurrency(Number(otherAlloc.amount))}`;
    }
  } else if (!isPayer && jorgeAlloc && st.paid_by_user_id === jorgeUserId) {
    const myAmount = Number(myAllocation?.amount ?? 0);
    if (myAmount > 0) debtNote = `Debes ${formatCurrency(myAmount)}`;
  }

  return (
    <div className="rounded-xl border border-stone-200 bg-white p-4">
      <div className="flex justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium text-stone-900">
            {st.transaction?.description ?? 'Gasto compartido'}
          </p>
          <p className="text-xs text-stone-500">
            Pagó {st.paid_by_name} · {formatTransactionDate(st.transaction?.occurred_at ?? st.created_at)}
          </p>
          <p className="text-xs text-stone-400">
            Jorge {snapshot.jorge_amount} € · Paula {snapshot.paula_amount} €
          </p>
        </div>
        <div className="text-right shrink-0">
          <p className="font-semibold">{formatCurrency(Number(st.total_amount))}</p>
          {debtNote && <p className="text-xs text-amber-700">{debtNote}</p>}
        </div>
      </div>
    </div>
  );
}
