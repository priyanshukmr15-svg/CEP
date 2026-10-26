import { z } from 'zod';

export const createBoardQuestionSchema = z
  .object({
    trigger: z.enum(['report', 'score_drop']),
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
    (d) => (d.trigger === 'report' ? Boolean(d.reportId) : Boolean(d.schoolId && d.cycleId)),
    { message: 'Provide reportId for report questions, or schoolId and cycleId for score drop questions' },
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

