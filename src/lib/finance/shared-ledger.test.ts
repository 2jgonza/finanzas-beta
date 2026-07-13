import { describe, it, expect } from 'vitest';
import {
  computeExpectedBalance,
  computeDebtFromEntry,
  EXPECTED_PAULA_OWES_JORGE,
  HISTORICAL_LEDGER,
  PROPORTIONAL_JORGE,
  PROPORTIONAL_PAULA,
} from '@/lib/finance/shared-ledger';

describe('shared ledger balance', () => {
  it('historical entries produce exactly 188.29', () => {
    const total = computeExpectedBalance();
    expect(Math.round(total * 100) / 100).toBe(EXPECTED_PAULA_OWES_JORGE);
  });

  it('50/50 split generates equal debt', () => {
    const entry = HISTORICAL_LEDGER.find((e) => e.description === 'Helados')!;
    expect(computeDebtFromEntry(entry, PROPORTIONAL_JORGE, PROPORTIONAL_PAULA)).toBe(4.75);
  });

  it('proportional split uses frozen amounts', () => {
    const entry = HISTORICAL_LEDGER.find((e) => e.description === 'Mercadona 1')!;
    expect(computeDebtFromEntry(entry, PROPORTIONAL_JORGE, PROPORTIONAL_PAULA)).toBe(38.96);
  });

  it('paula pays 100% paula generates no debt', () => {
    const entry = HISTORICAL_LEDGER.find((e) => e.description === 'Escurridor y sartenes')!;
    expect(Math.abs(computeDebtFromEntry(entry, PROPORTIONAL_JORGE, PROPORTIONAL_PAULA))).toBe(0);
  });

  it('subtotals match spec sections', () => {
    const fifty = ['Helados', 'Zana', 'Cena con amigos'].reduce(
      (s, d) => s + computeDebtFromEntry(HISTORICAL_LEDGER.find((e) => e.description === d)!, PROPORTIONAL_JORGE, PROPORTIONAL_PAULA),
      0,
    );
    expect(Math.round(fifty * 100) / 100).toBe(48.25);

    const hundredPaula = ['Decoración chino', 'Fire Stick'].reduce(
      (s, d) => s + computeDebtFromEntry(HISTORICAL_LEDGER.find((e) => e.description === d)!, PROPORTIONAL_JORGE, PROPORTIONAL_PAULA),
      0,
    );
    expect(Math.round(hundredPaula * 100) / 100).toBe(29.24);
  });
});
