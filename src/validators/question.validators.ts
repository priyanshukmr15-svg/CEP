import { z } from 'zod';

export const createBoardQuestionSchema = z
  .object({
    trigger: z.enum(['report', 'score_drop', 'general']),
    reportId: z.string().uuid().optional(),
    schoolId: z.string().uuid().optional(),
    cycleId: z.string().uuid().optional(),
    question: z
      .string()
      .trim()
      .min(10, 'Question must be at least 10 characters')
      .max(500, 'Question cannot exceed 500 characters'),
  })
  .refine(
    (d) =>
      d.trigger === 'report'
        ? Boolean(d.reportId)
        : d.trigger === 'score_drop'
        ? Boolean(d.schoolId && d.cycleId)
        : d.trigger === 'general'
        ? Boolean(d.schoolId)
        : false,
    { message: 'Provide required IDs for the selected trigger' },
  );

export const boardQuestionStatusQuerySchema = z.object({
  status: z.enum(['open', 'answered', 'no_response']).optional(),
});

export const answerBoardQuestionSchema = z.object({
  answer: z
    .string()
    .trim()
    .min(10, 'Answer must be at least 10 characters')
    .max(800, 'Answer cannot exceed 800 characters'),
});

export type CreateBoardQuestionInput = z.infer<typeof createBoardQuestionSchema>;
export type AnswerBoardQuestionInput = z.infer<typeof answerBoardQuestionSchema>;

