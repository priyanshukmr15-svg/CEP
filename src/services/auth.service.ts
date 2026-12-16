import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';
import { getConstraint, isUniqueViolation } from '../utils/dbErrors.js';
import * as studentRepository from '../repositories/student.repository.js';
import * as userRepository from '../repositories/user.repository.js';
import { pool } from '../config/db.js';
import type { UserRow } from '../repositories/user.repository.js';
import type { LoginInput, RegisterStudentInput } from '../validators/auth.validators.js';

// What we are willing to send to the client (never the password hash)
export function toPublicUser(user: UserRow) {
  return {
    id: user.id,
    fullName: user.full_name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    isVerified: user.is_verified,
  };
}

export function signAccessToken(user: UserRow): string {
  return jwt.sign({ role: user.role }, env.JWT_ACCESS_SECRET, {
    subject: user.id,
    expiresIn: env.JWT_ACCESS_EXPIRES_SECONDS,
  });
}

/**
 * Student-specific registration: creates the users row AND the student_profiles
 * row in a single transaction. Email is mandatory for students.
 */
export async function registerStudent(input: RegisterStudentInput) {
  const email = input.email.trim().toLowerCase();
  const phone = input.phone?.trim() || null;
  const passwordHash = await bcrypt.hash(input.password, 12);
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // 1. Create the user row.
    const user = await userRepository.createUser(
      {
        fullName: input.fullName.trim(),
        email,
        phone,
        passwordHash,
        role: 'student',
      },
      client,
    );

    // 2. Create the student profile – only if the school is approved and offers this class.
    const profile = await studentRepository.createProfile(
      {
        userId: user.id,
        schoolId: input.schoolId,
        classLevel: input.classLevel,
        section: input.section,
        academicYear: input.academicYear,
        dateOfBirth: input.dateOfBirth,
        studentIdNumber: input.studentIdNumber,
        guardianName: input.guardianName,
        photoUrl: input.photoUrl ?? null,
        idCardUrl: input.idCardUrl ?? null,
      },
      client,
    );

    if (!profile) {
      // School doesn't exist, isn't approved, or doesn't offer this class.
      throw new AppError(
        400,
        'School not found or not yet registered. Your school must be approved before you can sign up.',
      );
    }

    await client.query('COMMIT');
    return { user: toPublicUser(user), accessToken: signAccessToken(user) };
  } catch (error) {
    await client.query('ROLLBACK');
    if (isUniqueViolation(error)) {
      const constraint = getConstraint(error);
      if (constraint === 'users_email_key') {
        throw new AppError(409, 'This email is already registered');
      }
      if (constraint === 'users_phone_key') {
        throw new AppError(409, 'This phone number is already registered');
      }
      console.error('[auth] unexpected unique violation constraint:', constraint);
      throw new AppError(409, 'Could not create the account');
    }
    throw error;
  } finally {
    client.release();
  }
}

export async function login(input: LoginInput) {
  const user = await userRepository.findByIdentifier(input.identifier);
  const passwordMatches = user
    ? await bcrypt.compare(input.password, user.password_hash)
    : false;

  // Same message for "no such user" and "wrong password" so attackers can't
  // enumerate registered emails.
  if (!user || !passwordMatches) {
    throw new AppError(401, 'Invalid email/phone or password');
  }

  return { user: toPublicUser(user), accessToken: signAccessToken(user) };
}

export async function getCurrentUser(id: string) {
  const user = await userRepository.findById(id);
  if (!user) throw new AppError(404, 'User not found');
  return toPublicUser(user);
}
