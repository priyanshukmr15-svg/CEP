import { z } from 'zod';

export const rankingQuerySchema = z.object({
  city: z.string().trim().max(100).optional(),
  boardId: z.string().uuid().optional(),
  sort: z.enum(['score', 'improved']).default('score'),
});