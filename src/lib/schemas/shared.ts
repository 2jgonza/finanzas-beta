import { z } from 'zod';

const splitRuleTypeSchema = z.enum([
  '50_50',
  'proportional',
  '100_jorge',
  '100_paula',
  '80_20_paula',
  'custom',
]);

export const createSharedExpenseSchema = z.object({
  relationshipId: z.string().uuid(),
  paidByUserId: z.string().uuid(),
  accountId: z.string().uuid(),
  amount: z.number().positive(),
  occurredAt: z.string(),
  description: z.string().min(1),
  ruleType: splitRuleTypeSchema,
  categoryId: z.string().uuid().optional(),
  jorgePct: z.number().min(0).max(100).optional(),
  paulaPct: z.number().min(0).max(100).optional(),
  ruleReason: z.string().optional(),
  jorgeUserId: z.string().uuid(),
  paulaUserId: z.string().uuid(),
}).refine(
  (d) => d.ruleType !== 'custom' || (d.jorgePct != null && d.paulaPct != null),
  { message: 'Indica los porcentajes personalizados' },
);

export type CreateSharedExpenseInput = z.infer<typeof createSharedExpenseSchema>;

export const createSettlementSchema = z.object({
  relationshipId: z.string().uuid(),
  fromUserId: z.string().uuid(),
  toUserId: z.string().uuid(),
  amount: z.number().positive(),
  accountId: z.string().uuid(),
  toAccountId: z.string().uuid().optional(),
  settledAt: z.string(),
  description: z.string().optional(),
});

export type CreateSettlementInput = z.infer<typeof createSettlementSchema>;

export const updateProportionalRuleSchema = z.object({
  relationshipId: z.string().uuid(),
  jorgePercentage: z.number().min(0).max(100),
  paulaPercentage: z.number().min(0).max(100),
  reason: z.string().optional(),
}).refine(
  (d) => Math.abs(d.jorgePercentage + d.paulaPercentage - 100) < 0.02,
  { message: 'Los porcentajes deben sumar 100%' },
);

export type UpdateProportionalRuleInput = z.infer<typeof updateProportionalRuleSchema>;

export function buildSplitRuleOptions(jorgePct: number, paulaPct: number) {
  return [
    { value: 'proportional', label: `Proporción sueldos (${jorgePct.toFixed(2)} / ${paulaPct.toFixed(2)})` },
    { value: '50_50', label: '50 / 50' },
    { value: '100_jorge', label: '100 % Jorge' },
    { value: '100_paula', label: '100 % Paula' },
    { value: 'custom', label: 'Personalizada…' },
  ] as const;
}
