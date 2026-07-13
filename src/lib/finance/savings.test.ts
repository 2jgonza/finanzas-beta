import { describe, it, expect } from 'vitest';
import {
  computeSavings,
  affectsSavings,
  savingsDeltaPercent,
  transactionAmountSign,
} from '@/lib/finance/savings';
import {
  createExpenseSchema,
  createTransferSchema,
  createInvestmentSchema,
} from '@/lib/schemas/transaction';

const TEST_UUID = '550e8400-e29b-41d4-a716-446655440001';
const TEST_UUID_2 = '550e8400-e29b-41d4-a716-446655440002';

describe('computeSavings', () => {
  it('calculates income minus expenses', () => {
    expect(computeSavings(3000, 500)).toBe(2500);
    expect(computeSavings(1000, 1010)).toBe(-10);
  });
});

describe('affectsSavings', () => {
  it('returns true for income, expense, investment', () => {
    expect(affectsSavings('income')).toBe(true);
    expect(affectsSavings('expense')).toBe(true);
    expect(affectsSavings('investment')).toBe(true);
  });

  it('returns false for transfer and reimbursement', () => {
    expect(affectsSavings('transfer')).toBe(false);
    expect(affectsSavings('reimbursement')).toBe(false);
  });
});

describe('savingsDeltaPercent', () => {
  it('calculates percent change', () => {
    expect(savingsDeltaPercent(1100, 1000)).toBe(10);
    expect(savingsDeltaPercent(900, 1000)).toBe(-10);
  });

  it('returns null when previous is zero', () => {
    expect(savingsDeltaPercent(100, 0)).toBeNull();
  });
});

describe('transactionAmountSign', () => {
  it('classifies transaction signs', () => {
    expect(transactionAmountSign('income')).toBe('positive');
    expect(transactionAmountSign('expense')).toBe('negative');
    expect(transactionAmountSign('transfer')).toBe('neutral');
  });
});

describe('createExpenseSchema', () => {
  it('validates expense input', () => {
    const result = createExpenseSchema.safeParse({
      accountId: TEST_UUID,
      amount: 10,
      occurredAt: '2026-07-13T12:00:00Z',
      description: 'Libro',
    });
    expect(result.success).toBe(true);
  });
});

describe('createTransferSchema', () => {
  it('rejects same account transfer', () => {
    const result = createTransferSchema.safeParse({
      fromAccountId: TEST_UUID,
      toAccountId: TEST_UUID,
      amount: 100,
      occurredAt: '2026-07-13T12:00:00Z',
      description: 'Transferencia',
    });
    expect(result.success).toBe(false);
  });

  it('accepts valid transfer', () => {
    const result = createTransferSchema.safeParse({
      fromAccountId: TEST_UUID,
      toAccountId: TEST_UUID_2,
      amount: 100,
      occurredAt: '2026-07-13T12:00:00Z',
      description: 'Transferencia',
    });
    expect(result.success).toBe(true);
  });
});

describe('createInvestmentSchema', () => {
  it('accepts principal and fee', () => {
    const result = createInvestmentSchema.safeParse({
      accountId: TEST_UUID,
      assetId: TEST_UUID_2,
      principal: 500,
      fee: 5,
      occurredAt: '2026-07-13T12:00:00Z',
      description: 'Compra BTC',
    });
    expect(result.success).toBe(true);
  });
});
