import { z } from 'zod';

export const rankingQuerySchema = z.object({
  city: z.string().trim().max(100).optional(),
  boardId: z.string().uuid().optional(),
  board: z.enum(['CBSE', 'ICSE', 'GOVERNMENT']).optional(),
  sort: z.enum(['score', 'improved']).default('score'),
});