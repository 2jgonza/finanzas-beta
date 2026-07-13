/**
 * Historical Jorge–Paula shared ledger seed
 * Run via seed-dev.ts after foundation seed
 */

export const PROPORTIONAL_JORGE = 68.62;
export const PROPORTIONAL_PAULA = 31.38;

export interface SharedLedgerEntry {
  description: string;
  amount: number;
  ruleType: '50_50' | 'proportional' | '100_paula' | '80_20_paula' | '100_paula_paula_pays';
  paidBy: 'jorge' | 'paula';
  jorgeAmount?: number;
  paulaAmount?: number;
  date: string;
  reason?: string;
}

export const HISTORICAL_LEDGER: SharedLedgerEntry[] = [
  // 17.1 — 50/50
  { description: 'Helados', amount: 9.5, ruleType: '50_50', paidBy: 'jorge', date: '2026-06-05' },
  { description: 'Zana', amount: 20.8, ruleType: '50_50', paidBy: 'jorge', date: '2026-06-08' },
  { description: 'Cena con amigos', amount: 66.2, ruleType: '50_50', paidBy: 'jorge', date: '2026-06-12' },

  // 17.2 — 100% Paula
  { description: 'Decoración chino', amount: 9.25, ruleType: '100_paula', paidBy: 'jorge', date: '2026-06-15', reason: 'Pacto temporal hogar' },
  { description: 'Fire Stick', amount: 19.99, ruleType: '100_paula', paidBy: 'jorge', date: '2026-06-18', reason: 'Pacto temporal hogar' },

  // 17.3 — 80% Paula
  { description: 'Consum', amount: 20.26, ruleType: '80_20_paula', paidBy: 'jorge', date: '2026-06-20', reason: 'Compra prácticamente toda para Paula' },

  // 17.4 — Proporcional 68.62/31.38
  { description: 'Mercadona 1', amount: 124.15, ruleType: 'proportional', paidBy: 'jorge', jorgeAmount: 85.19, paulaAmount: 38.96, date: '2026-06-22' },
  { description: 'Mercadona 2', amount: 123.34, ruleType: 'proportional', paidBy: 'jorge', jorgeAmount: 84.64, paulaAmount: 38.7, date: '2026-06-23' },
  { description: 'Consum', amount: 7.58, ruleType: 'proportional', paidBy: 'jorge', jorgeAmount: 5.2, paulaAmount: 2.38, date: '2026-06-24' },
  { description: 'Consum', amount: 6.89, ruleType: 'proportional', paidBy: 'jorge', jorgeAmount: 4.73, paulaAmount: 2.16, date: '2026-06-25' },
  { description: 'Consum', amount: 5.57, ruleType: 'proportional', paidBy: 'jorge', jorgeAmount: 3.82, paulaAmount: 1.75, date: '2026-06-26' },
  { description: 'Charter', amount: 6.99, ruleType: 'proportional', paidBy: 'jorge', jorgeAmount: 4.8, paulaAmount: 2.19, date: '2026-06-27' },
  { description: 'Charter', amount: 3.54, ruleType: 'proportional', paidBy: 'jorge', jorgeAmount: 2.43, paulaAmount: 1.11, date: '2026-06-28' },
  { description: 'Consum Cortes', amount: 16.64, ruleType: 'proportional', paidBy: 'jorge', jorgeAmount: 11.42, paulaAmount: 5.22, date: '2026-06-29' },
  { description: 'Consum Cortes', amount: 6.74, ruleType: 'proportional', paidBy: 'jorge', jorgeAmount: 4.62, paulaAmount: 2.12, date: '2026-06-30' },

  // 17.5 — Paula pays 100% Paula (0 debt)
  { description: 'Escurridor y sartenes', amount: 48.78, ruleType: '100_paula_paula_pays', paidBy: 'paula', date: '2026-07-01', reason: 'Pacto temporal hogar' },
];

export const EXPECTED_PAULA_OWES_JORGE = 188.29;

export function computeDebtFromEntry(
  entry: SharedLedgerEntry,
  jorgePct: number,
  _paulaPct: number,
): number {
  let jorgeAmount: number;
  let paulaAmount: number;

  switch (entry.ruleType) {
    case '50_50':
      jorgeAmount = entry.amount / 2;
      paulaAmount = entry.amount / 2;
      break;
    case '100_paula':
    case '100_paula_paula_pays':
      jorgeAmount = 0;
      paulaAmount = entry.amount;
      break;
    case '80_20_paula':
      jorgeAmount = entry.amount * 0.2;
      paulaAmount = entry.amount * 0.8;
      break;
    case 'proportional':
      jorgeAmount = entry.jorgeAmount ?? entry.amount * jorgePct / 100;
      paulaAmount = entry.paulaAmount ?? entry.amount - jorgeAmount;
      break;
    default:
      jorgeAmount = entry.amount / 2;
      paulaAmount = entry.amount / 2;
  }

  if (entry.paidBy === 'jorge') {
    return paulaAmount;
  }
  return -jorgeAmount;
}

export function computeExpectedBalance(): number {
  return HISTORICAL_LEDGER.reduce(
    (sum, e) => sum + computeDebtFromEntry(e, PROPORTIONAL_JORGE, PROPORTIONAL_PAULA),
    0,
  );
}
