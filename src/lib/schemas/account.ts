import { z } from 'zod';

export const accountTypeSchema = z.enum([
  'checking',
  'savings',
  'restricted_liquidity',
  'joint',
]);

export const createAccountSchema = z.object({
  name: z.string().min(1, 'Nombre requerido').max(100),
  accountType: accountTypeSchema,
  isShared: z.boolean().default(false),
  ownershipPercentage: z
    .number()
    .min(0)
    .max(100)
    .default(100),
});

export const openingBalanceSchema = z.object({
  accountId: z.string().uuid(),
  amount: z.number(),
  asOfDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  note: z.string().optional(),
});

export const accountMembersOwnershipSchema = z
  .array(
    z.object({
      userId: z.string().uuid(),
      ownershipPercentage: z.number().min(0).max(100),
    }),
  )
  .refine(
    (members) => {
      const total = members.reduce((sum, m) => sum + m.ownershipPercentage, 0);
      return Math.abs(total - 100) < 0.01;
    },
    { message: 'Los porcentajes de titularidad deben sumar 100%' },
  );

export type CreateAccountInput = z.infer<typeof createAccountSchema>;
export type OpeningBalanceInput = z.infer<typeof openingBalanceSchema>;
