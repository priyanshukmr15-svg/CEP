import { z } from 'zod';

export const registerSchoolSchema = z.object({
  admin: z.object({
    fullName: z.string().trim().min(2).max(100),
    email: z.string().trim().toLowerCase().email(),
    password: z.string().min(8).max(72),
  }),
  school: z
    .object({
      name: z.string().trim().min(2).max(150),
      udiseCode: z.string().trim().regex(/^\d{11}$/, 'UDISE code must be 11 digits'),
      boardId: z.string().uuid(),
      schoolType: z.enum(['government', 'private', 'aided', 'municipal']),
      address: z.string().trim().max(300).optional(),
      city: z.string().trim().min(2).max(100),
      district: z.string().trim().min(2).max(100),
      state: z.string().trim().min(2).max(100),
      classFrom: z.number().int().min(1).max(12),
      classTo: z.number().int().min(1).max(12),
    })
    .refine((s) => s.classFrom <= s.classTo, {
      message: 'classFrom must not be greater than classTo',
      path: ['classFrom'],
    }),
});

export const searchSchoolsSchema = z.object({
  search: z.string().trim().max(100).optional(),
  city: z.string().trim().max(100).optional(),
  boardId: z.string().uuid().optional(),
});

export type RegisterSchoolInput = z.infer<typeof registerSchoolSchema>;
export type SearchSchoolsInput = z.infer<typeof searchSchoolsSchema>;