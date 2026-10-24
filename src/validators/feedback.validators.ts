import { z } from 'zod';

export const submitFeedbackSchema = z.object({
  childId: z.string().uuid().optional(),
  answers: z
    .array(
      z.object({
        questionId:     z.string().uuid(),
        value:          z.union([z.boolean(), z.number(), z.string(), z.null()]),
        notApplicable:  z.boolean().optional(),
        attachmentIds:  z.array(z.string().uuid()).max(1).optional(),
      }),
    )
    .min(1)
    .max(50),
});

export type SubmitFeedbackInput = z.infer<typeof submitFeedbackSchema>;

export const schoolSummaryQuerySchema = z.object({
  childId: z.string().uuid().optional(),
});
