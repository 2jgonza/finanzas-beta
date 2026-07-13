import { z } from 'zod';

export const createInvitationSchema = z.object({
  relationshipId: z.string().uuid(),
  invitedEmail: z.string().email('Email inválido'),
});

export const acceptInvitationSchema = z.object({
  token: z.string().uuid('Token inválido'),
});

export type CreateInvitationInput = z.infer<typeof createInvitationSchema>;
export type AcceptInvitationInput = z.infer<typeof acceptInvitationSchema>;
