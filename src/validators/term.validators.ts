import { z } from 'zod';

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use the format YYYY-MM-DD')
  .refine((s) => !Number.isNaN(Date.parse(s)), 'Invalid date');

export const createTermSchema = z
  .object({
    academicYear: z.string().trim().regex(/^\d{4}-\d{2}$/, 'Use the format 2026-27'),
    termNumber: z.number().int().min(1).max(4),
    startDate: isoDate,
    endDate: isoDate,
  })
  .refine((t) => t.startDate <= t.endDate, {
    message: 'startDate must not be after endDate',
    path: ['startDate'],
  });

export type CreateTermInput = z.infer<typeof createTermSchema>;