import type { MonthlySavings, TransactionType } from '@/lib/types/transactions';
import { SAVINGS_AFFECTING_TYPES } from '@/lib/types/transactions';

export function computeSavings(income: number, expenses: number): number {
  return Math.round((income - expenses) * 100) / 100;
}

export function affectsSavings(type: TransactionType): boolean {
  return SAVINGS_AFFECTING_TYPES.includes(type);
}

export function formatMonthYear(date: Date): string {
  return new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric' }).format(date);
}

export function getCurrentMonthYear(): { year: number; month: number } {
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1 };
}

export function getPreviousMonthYear(): { year: number; month: number } {
  const now = new Date();
  const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  return { year: prev.getFullYear(), month: prev.getMonth() + 1 };
}

export function savingsDeltaPercent(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return Math.round(((current - previous) / Math.abs(previous)) * 100);
}

export function parseMonthlySavings(row: MonthlySavings): MonthlySavings {
  return {
    income_total: Number(row.income_total),
    expense_total: Number(row.expense_total),
    savings: Number(row.savings),
  };
}

export function transactionAmountSign(type: TransactionType): 'positive' | 'negative' | 'neutral' {
  switch (type) {
    case 'income':
    case 'reimbursement':
      return 'positive';
    case 'expense':
    case 'investment':
      return 'negative';
    default:
      return 'neutral';
  }
}
