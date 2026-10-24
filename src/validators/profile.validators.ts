import { z } from 'zod';

const academicYear = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}$/, 'Use the format 2026-27');

export const createStudentProfileSchema = z.object({
  schoolId:        z.string().uuid(),
  classLevel:      z.number().int().min(7).max(12),
  section:         z.enum(['A', 'B', 'C', 'D', 'E']),
  academicYear,
  dateOfBirth:     z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD'),
  studentIdNumber: z.string().trim().min(1).max(50),
  guardianName:    z.string().trim().min(2).max(100),
});

export const createChildSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  relationship: z.string().trim().min(2).max(50),
  schoolId: z.string().uuid(),
  classLevel: z.number().int().min(1).max(6),
  academicYear,
});

export const reviewListQuerySchema = z.object({
  status: z.enum(['pending', 'approved', 'rejected']).default('pending'),
});

export const reviewDecisionSchema = z
  .object({
    decision: z.enum(['approved', 'rejected']),
    reason: z.string().trim().min(3).max(300).optional(),
  })
  .refine((d) => d.decision !== 'rejected' || d.reason, {
    message: 'A reason is required when rejecting',
    path: ['reason'],
  });

export const idParamSchema = z.object({ id: z.string().uuid() });

export type CreateStudentProfileInput = z.infer<typeof createStudentProfileSchema>;
export type CreateChildInput = z.infer<typeof createChildSchema>;
export type ReviewDecisionInput = z.infer<typeof reviewDecisionSchema>;