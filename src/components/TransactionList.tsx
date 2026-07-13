import Link from 'next/link';
import { formatCurrency } from '@/lib/finance/accounts';
import {
  formatTransactionDate,
  formatTransactionAmount,
  typeLabel,
} from '@/lib/finance/transaction-display';
import type { TransactionWithDetails } from '@/lib/types/transactions';

interface TransactionListProps {
  transactions: TransactionWithDetails[];
}

export function TransactionList({ transactions }: TransactionListProps) {
  if (transactions.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-stone-300 bg-white px-6 py-12 text-center">
        <p className="text-stone-500">Sin movimientos todavía</p>
        <Link href="/add" className="mt-2 inline-block text-sm font-medium text-emerald-600">
          Registrar el primero →
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {transactions.map((tx) => {
        const displayAmount = getListAmount(tx);
        const formatted = formatTransactionAmount(tx.type, displayAmount);

        return (
          <Link
            key={tx.id}
            href={`/movements/${tx.id}`}
            className="flex items-center justify-between rounded-xl border border-stone-200 bg-white p-4 transition hover:border-stone-300"
          >
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium text-stone-900">{tx.description}</p>
              <p className="text-xs text-stone-500">
                {typeLabel(tx.type)}
                {tx.category ? ` · ${tx.category.name}` : ''}
                {' · '}
                {formatTransactionDate(tx.occurred_at)}
              </p>
            </div>
            <p className={`ml-3 shrink-0 font-semibold ${formatted.className}`}>
              {formatted.text}
            </p>
          </Link>
        );
      })}
    </div>
  );
}

function getListAmount(tx: TransactionWithDetails): number {
  if (tx.type === 'investment') {
    const meta = tx.metadata as { fee?: number; principal?: number };
    return Number(meta.principal ?? 0) + Number(meta.fee ?? 0);
  }
  if (tx.type === 'transfer' || tx.type === 'reimbursement') {
    const creditLeg = tx.legs?.find((l) => l.leg_type === 'credit' && l.account_id);
    const debitLeg = tx.legs?.find((l) => l.leg_type === 'debit' && l.account_id);
    return Number(creditLeg?.amount ?? debitLeg?.amount ?? 0);
  }
  const alloc = tx.allocations?.[0];
  if (alloc) return Number(alloc.allocated_amount);
  return 0;
}

export function SavingsCard({
  income,
  expenses,
  savings,
  monthLabel,
  previousSavings,
}: {
  income: number;
  expenses: number;
  savings: number;
  monthLabel: string;
  previousSavings: number | null;
}) {
  const delta = previousSavings !== null ? savings - previousSavings : null;

  return (
    <section className="mb-6 rounded-2xl bg-white border border-stone-200 p-5 shadow-sm">
      <p className="text-sm font-medium text-stone-500">Ahorro de {monthLabel}</p>
      <p className={`mt-1 text-3xl font-bold tracking-tight ${savings >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
        {formatCurrency(savings)}
      </p>
      <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
        <div>
          <p className="text-stone-500">Ingresos</p>
          <p className="font-semibold text-emerald-600">{formatCurrency(income)}</p>
        </div>
        <div>
          <p className="text-stone-500">Gastos atribuibles</p>
          <p className="font-semibold text-stone-900">{formatCurrency(expenses)}</p>
        </div>
      </div>
      {delta !== null && (
        <p className="mt-3 text-xs text-stone-500">
          {delta >= 0 ? '↑' : '↓'} {formatCurrency(Math.abs(delta))} vs mes anterior
        </p>
      )}
    </section>
  );
}
