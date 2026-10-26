import { z } from 'zod';

export const issueStatusQuerySchema = z.object({
  status: z.enum(['open', 'in_review', 'reopened', 'proof_submitted', 'resolved']).default('open'),
});

export const acknowledgeIssueSchema = z.object({
  note: z.string().trim().max(300).optional(),
});

// Sent as multipart form fields (the proof files travel in the same request).
export const resolveIssueSchema = z.object({
  note: z.string().trim().min(10, 'Describe what was done (at least 10 characters)').max(500),
});

export const confirmFixSchema = z
  .object({
    fixed: z.boolean(),
    note: z.string().trim().min(5).max(300).optional(),
    shareDetails: z.boolean().optional(),
  })
  .refine((d) => d.fixed || Boolean(d.note), {
    message: 'Tell us what is still wrong (at least 5 characters)',
    path: ['note'],
  });

export const attachmentParamsSchema = z.object({
  attachmentId: z.string().uuid(),
});
