import { z } from 'zod';

export const relationshipTypeSchema = z.enum([
  'couple',
  'roommate',
  'family',
  'friend',
  'partner',
  'other',
]);

export const createRelationshipSchema = z.object({
  name: z.string().min(1, 'Nombre requerido').max(100),
  relationshipType: relationshipTypeSchema.default('couple'),
});

export type CreateRelationshipInput = z.infer<typeof createRelationshipSchema>;
