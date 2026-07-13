import { formatCurrency } from '@/lib/finance/accounts';
import type { TransactionType } from '@/lib/types/transactions';
import { TRANSACTION_TYPE_LABELS } from '@/lib/types/transactions';
import { transactionAmountSign } from '@/lib/finance/savings';

export function formatTransactionDate(iso: string): string {
  return new Intl.DateTimeFormat('es-ES', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(iso));
}

export function formatTransactionAmount(
  type: TransactionType,
  amount: number,
): { text: string; className: string } {
  const sign = transactionAmountSign(type);
  const prefix = sign === 'positive' ? '+' : sign === 'negative' ? '−' : '';
  const className =
    sign === 'positive'
      ? 'text-emerald-600'
      : sign === 'negative'
        ? 'text-stone-900'
        : 'text-stone-600';

  return {
    text: sign === 'neutral' ? formatCurrency(amount) : `${prefix}${formatCurrency(amount)}`,
    className,
  };
}

export function getTransactionDisplayAmount(
  type: TransactionType,
  legs: { leg_type: string; amount: number; account_id: string | null }[],
): number {
  const accountLegs = legs.filter((l) => l.account_id);
  if (!accountLegs.length) return 0;

  const total = accountLegs.reduce((sum, leg) => {
    const signed = leg.leg_type === 'debit' ? leg.amount : -leg.amount;
    return sum + signed;
  }, 0);

  return Math.abs(total);
}

export function typeLabel(type: TransactionType): string {
  return TRANSACTION_TYPE_LABELS[type] ?? type;
}

export const ADD_TYPE_OPTIONS = [
  { value: 'expense', label: 'Gasto', icon: '💸' },
  { value: 'income', label: 'Ingreso', icon: '💰' },
  { value: 'transfer', label: 'Transferencia', icon: '↔️' },
  { value: 'investment', label: 'Inversión', icon: '📈' },
  { value: 'reimbursement', label: 'Reembolso', icon: '🏢' },
] as const;
