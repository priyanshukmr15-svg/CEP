import { z } from 'zod';

const academicYear = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}$/, 'Use the format 2026-27');

// Used by students at sign-up — email is required; profile created in same request.
export const registerStudentSchema = z.object({
  // Account
  fullName:        z.string().trim().min(2).max(100),
  email:           z.string().trim().toLowerCase().email(),
  phone:           z
    .union([z.string(), z.null()])
    .optional()
    .transform((v) => {
      const trimmed = v?.trim();
      return trimmed ? trimmed : null;
    }),
  password:        z.string().min(8).max(72),
  // School & academic
  schoolId:        z.string().uuid(),
  classLevel:      z.number().int().min(7).max(12),
  section:         z.enum(['A', 'B', 'C', 'D', 'E']),
  academicYear:    academicYear,
  dateOfBirth:     z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD'),
  studentIdNumber: z.string().trim().min(1).max(50),
  // Guardian
  guardianName:    z.string().trim().min(2).max(100),
  // File URLs (uploaded before this call or as part of multipart processing)
  photoUrl:        z.string().url().optional(),
  idCardUrl:       z.string().url().optional(),
});

export const loginSchema = z.object({
  identifier: z.string().trim().toLowerCase().min(3), // email or phone
  password: z.string().min(1),
});

export type RegisterStudentInput = z.infer<typeof registerStudentSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
