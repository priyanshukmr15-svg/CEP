import { z } from 'zod';
import { facilityCategories } from './facility.validators.js';

export const createSafetyReportSchema = z.object({
  category: z.enum(['safety', 'bullying', 'facility', 'other']),
  description: z.string().trim().min(10).max(1000),
  childId: z.string().uuid().optional(), // only parents send this
});

export const safetyStatusQuerySchema = z.object({
  status: z.enum(['open', 'in_review', 'proof_submitted', 'reopened', 'resolved', 'dismissed']).default('open'),
});

export const updateSafetyReportSchema = z.object({
  status: z.enum(['in_review', 'resolved', 'dismissed']),
});

export const commentParamsSchema = z.object({
  submissionId: z.string().uuid(),
  questionId: z.string().uuid(),
});

export const commentDecisionSchema = z
  .object({
    decision: z.enum(['approved', 'rejected']),
    reason: z.string().trim().min(3).max(200).optional(),
  })
  .refine((d) => d.decision !== 'rejected' || d.reason, {
    message: 'A reason is required when rejecting a comment',
    path: ['reason'],
  });

export const addEvidenceSchema = z.object({
  category: z.enum(facilityCategories),
  url: z
    .string()
    .trim()
    .max(500)
    .url()
    // Only normal web links: blocks things like javascript: links.
    .refine((u) => /^https?:\/\//i.test(u), 'Only http or https links are allowed'),
  fileType: z.enum(['photo', 'document', 'timetable', 'invoice', 'certificate']).default('photo'),
  name: z.string().trim().max(150).optional(),
});

export type CreateSafetyReportInput = z.infer<typeof createSafetyReportSchema>;
export type AddEvidenceInput = z.infer<typeof addEvidenceSchema>;