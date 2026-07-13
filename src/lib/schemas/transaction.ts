import { z } from 'zod';

export const transactionTypeSchema = z.enum([
  'income',
  'expense',
  'transfer',
  'reimbursement',
  'investment',
]);

const baseFields = {
  occurredAt: z.string().min(1, 'Fecha requerida'),
  description: z.string().min(1, 'Descripción requerida').max(200),
};

export const createExpenseSchema = z.object({
  ...baseFields,
  accountId: z.string().uuid(),
  amount: z.number().positive('Importe debe ser positivo'),
  categoryId: z.string().uuid().optional(),
});

export const createIncomeSchema = z.object({
  ...baseFields,
  accountId: z.string().uuid(),
  amount: z.number().positive('Importe debe ser positivo'),
  categoryId: z.string().uuid().optional(),
});

export const createTransferSchema = z.object({
  ...baseFields,
  fromAccountId: z.string().uuid(),
  toAccountId: z.string().uuid(),
  amount: z.number().positive('Importe debe ser positivo'),
}).refine((d) => d.fromAccountId !== d.toAccountId, {
  message: 'Las cuentas deben ser distintas',
  path: ['toAccountId'],
});

export const createInvestmentSchema = z.object({
  ...baseFields,
  accountId: z.string().uuid(),
  assetId: z.string().uuid(),
  principal: z.number().positive('Principal debe ser positivo'),
  fee: z.number().min(0, 'Comisión no puede ser negativa'),
  categoryId: z.string().uuid().optional(),
});

export const createReimbursementSchema = z.object({
  ...baseFields,
  accountId: z.string().uuid(),
  receivableAssetId: z.string().uuid(),
  amount: z.number().positive('Importe debe ser positivo'),
});

export const updateTransactionSchema = z.object({
  transactionId: z.string().uuid(),
  description: z.string().min(1).max(200).optional(),
  categoryId: z.string().uuid().nullable().optional(),
  occurredAt: z.string().optional(),
});

export type CreateExpenseInput = z.infer<typeof createExpenseSchema>;
export type CreateIncomeInput = z.infer<typeof createIncomeSchema>;
export type CreateTransferInput = z.infer<typeof createTransferSchema>;
export type CreateInvestmentInput = z.infer<typeof createInvestmentSchema>;
export type CreateReimbursementInput = z.infer<typeof createReimbursementSchema>;
export type UpdateTransactionInput = z.infer<typeof updateTransactionSchema>;
