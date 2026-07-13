import type { AccountBalance, AccountWithOwnership } from '@/lib/types/database';

export function computePersonalBalance(
  balance: number,
  ownershipPercentage: number,
): number {
  return Math.round(balance * (ownershipPercentage / 100) * 100) / 100;
}

export function computeTotalPersonalBalance(
  accounts: AccountWithOwnership[],
): number {
  return Math.round(
    accounts.reduce((sum, a) => sum + a.personal_balance, 0) * 100,
  ) / 100;
}

export function computeTotalAccountBalance(
  accounts: AccountBalance[],
): number {
  return Math.round(
    accounts.reduce((sum, a) => sum + Number(a.balance), 0) * 100,
  ) / 100;
}

export function formatCurrency(amount: number, currency = 'EUR'): string {
  return new Intl.NumberFormat('es-ES', {
    style: 'currency',
    currency,
  }).format(amount);
}

export const JORGE_EXPECTED_TOTAL_OWNERSHIP = 15249.62;

export const JORGE_ACCOUNTS_SEED = [
  { name: 'Revolut remunerada', accountType: 'checking' as const, amount: 14242.06, isShared: false },
  { name: 'Revolut personal', accountType: 'checking' as const, amount: 8.35, isShared: false },
  { name: 'Sabadell', accountType: 'checking' as const, amount: 78.03, isShared: false },
  { name: 'Edenred', accountType: 'restricted_liquidity' as const, amount: 457.09, isShared: false },
  { name: 'Revolut conjunta', accountType: 'joint' as const, amount: 464.09, isShared: true },
] as const;
