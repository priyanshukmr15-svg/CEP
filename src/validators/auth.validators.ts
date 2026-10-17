import { z } from 'zod';

export const registerSchema = z
  .object({
    fullName: z.string().trim().min(2).max(100),
    email: z.string().trim().toLowerCase().email().optional(),
    phone: z
      .string()
      .trim()
      .regex(/^\+?[0-9]{10,13}$/, 'Invalid phone number')
      .optional(),
    password: z.string().min(8).max(72),
    role: z.enum(['student', 'parent']),
  })
  .refine((data) => data.email || data.phone, {
    message: 'Email or phone is required',
    path: ['email'],
  });

export const loginSchema = z.object({
  identifier: z.string().trim().toLowerCase().min(3), // email or phone
  password: z.string().min(1),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;