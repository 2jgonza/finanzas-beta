import { formatCurrency } from '@/lib/finance/accounts';

export function formatBalanceMessage(
  balance: number,
  otherName: string,
): { text: string; className: string } {
  const abs = Math.abs(balance);
  if (Math.abs(abs) < 0.01) {
    return { text: 'Estáis en paz 🤝', className: 'text-stone-600' };
  }
  if (balance > 0) {
    return {
      text: `${otherName} te debe ${formatCurrency(abs)}`,
      className: 'text-emerald-700',
    };
  }
  return {
    text: `Debes a ${otherName} ${formatCurrency(abs)}`,
    className: 'text-amber-700',
  };
}

export function previewSharedExpense(
  amount: number,
  ruleType: string,
  jorgePct?: number,
  paulaPct?: number,
): { jorge: number; paula: number; debt: number } {
  let jPct: number;

  switch (ruleType) {
    case '50_50': jPct = 50; break;
    case 'proportional': jPct = jorgePct ?? 68.62; break;
    case '100_jorge': jPct = 100; break;
    case '100_paula': jPct = 0; break;
    case '80_20_paula': jPct = 20; break;
    case 'custom':
    default:
      jPct = jorgePct ?? 50;
  }

  const jorge = Math.round(amount * jPct) / 100;
  const paula = Math.round((amount - jorge) * 100) / 100;
  return { jorge, paula, debt: paula };
}
