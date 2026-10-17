import { z } from 'zod';

export const submitFeedbackSchema = z.object({
  childId: z.string().uuid().optional(), // only parents send this
  answers: z
    .array(
      z.object({
        questionId: z.string().uuid(),
        value: z.union([z.boolean(), z.number(), z.string()]),
      }),
    )
    .min(1)
    .max(50),
});

export type SubmitFeedbackInput = z.infer<typeof submitFeedbackSchema>;