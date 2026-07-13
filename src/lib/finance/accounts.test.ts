import { describe, it, expect } from 'vitest';
import {
  computePersonalBalance,
  computeTotalPersonalBalance,
  JORGE_EXPECTED_TOTAL_OWNERSHIP,
} from '@/lib/finance/accounts';
import { createAccountSchema, accountMembersOwnershipSchema } from '@/lib/schemas/account';
import { createRelationshipSchema } from '@/lib/schemas/relationship';
import { createInvitationSchema } from '@/lib/schemas/invitation';

const TEST_UUID_1 = '550e8400-e29b-41d4-a716-446655440001';
const TEST_UUID_2 = '550e8400-e29b-41d4-a716-446655440002';
const TEST_UUID_3 = '550e8400-e29b-41d4-a716-446655440003';

describe('computePersonalBalance', () => {
  it('calculates ownership share correctly', () => {
    expect(computePersonalBalance(464.09, 100)).toBe(464.09);
    expect(computePersonalBalance(464.09, 0)).toBe(0);
    expect(computePersonalBalance(1000, 50)).toBe(500);
  });
});

describe('computeTotalPersonalBalance', () => {
  it('sums personal balances across accounts', () => {
    const accounts = [
      { personal_balance: 14242.06 },
      { personal_balance: 8.35 },
      { personal_balance: 78.03 },
      { personal_balance: 457.09 },
      { personal_balance: 464.09 },
    ] as Parameters<typeof computeTotalPersonalBalance>[0];

    expect(computeTotalPersonalBalance(accounts)).toBe(JORGE_EXPECTED_TOTAL_OWNERSHIP);
  });
});

describe('createAccountSchema', () => {
  it('validates valid account input', () => {
    const result = createAccountSchema.safeParse({
      name: 'Revolut',
      accountType: 'checking',
      isShared: false,
      ownershipPercentage: 100,
    });
    expect(result.success).toBe(true);
  });

  it('rejects empty name', () => {
    const result = createAccountSchema.safeParse({
      name: '',
      accountType: 'checking',
    });
    expect(result.success).toBe(false);
  });

  it('rejects invalid ownership percentage', () => {
    const result = createAccountSchema.safeParse({
      name: 'Test',
      accountType: 'checking',
      ownershipPercentage: 150,
    });
    expect(result.success).toBe(false);
  });
});

describe('accountMembersOwnershipSchema', () => {
  it('accepts percentages summing to 100', () => {
    const result = accountMembersOwnershipSchema.safeParse([
      { userId: TEST_UUID_1, ownershipPercentage: 68.62 },
      { userId: TEST_UUID_2, ownershipPercentage: 31.38 },
    ]);
    expect(result.success).toBe(true);
  });

  it('rejects percentages not summing to 100', () => {
    const result = accountMembersOwnershipSchema.safeParse([
      { userId: TEST_UUID_1, ownershipPercentage: 50 },
      { userId: TEST_UUID_2, ownershipPercentage: 40 },
    ]);
    expect(result.success).toBe(false);
  });
});

describe('createRelationshipSchema', () => {
  it('validates relationship creation', () => {
    const result = createRelationshipSchema.safeParse({
      name: 'Jorge – Paula',
      relationshipType: 'couple',
    });
    expect(result.success).toBe(true);
  });
});

describe('createInvitationSchema', () => {
  it('validates invitation with email', () => {
    const result = createInvitationSchema.safeParse({
      relationshipId: TEST_UUID_3,
      invitedEmail: 'paula.buleo.iranzo@gmail.com',
    });
    expect(result.success).toBe(true);
  });

  it('rejects invalid email', () => {
    const result = createInvitationSchema.safeParse({
      relationshipId: TEST_UUID_3,
      invitedEmail: 'not-an-email',
    });
    expect(result.success).toBe(false);
  });
});
