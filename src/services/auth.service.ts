import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';
import { isUniqueViolation } from '../utils/dbErrors.js';
import * as userRepository from '../repositories/user.repository.js';
import { pool } from '../config/db.js';
import type { UserRow } from '../repositories/user.repository.js';
import type { LoginInput, RegisterInput, RegisterStudentInput } from '../validators/auth.validators.js';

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

// Parent / generic registration (email OR phone).
export async function register(input: RegisterInput) {
  const passwordHash = await bcrypt.hash(input.password, 12);

  try {
    const user = await userRepository.createUser({
      fullName: input.fullName,
      email: input.email ?? null,
      phone: input.phone ?? null,
      passwordHash,
      role: input.role,
    });
    return { user: toPublicUser(user), accessToken: signAccessToken(user) };
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new AppError(409, 'An account with this email or phone already exists');
    }
    throw error;
  }
}

/**
 * Student-specific registration: creates the users row AND the student_profiles
 * row in a single transaction. Email is mandatory for students.
 */
export async function registerStudent(input: RegisterStudentInput) {
  const passwordHash = await bcrypt.hash(input.password, 12);
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // 1. Create the user row.
    const userResult = await client.query<UserRow>(
      `INSERT INTO users (full_name, email, password_hash, role)
       VALUES ($1, $2, $3, 'student')
       RETURNING *`,
      [input.fullName, input.email, passwordHash],
    );
    const user = userResult.rows[0];
    if (!user) throw new Error('User insert returned no row');

    // 2. Create the student profile – only if the school is approved and offers this class.
    const profileResult = await client.query(
      `INSERT INTO student_profiles
         (user_id, school_id, class_level, section, academic_year,
          date_of_birth, student_id_number, guardian_name, photo_url, id_card_url)
       SELECT $1::uuid, s.id, $3::smallint, $4::text, $5::text,
              $6::date, $7::text, $8::text, $9::text, $10::text
       FROM schools s
       WHERE s.id = $2::uuid
         AND s.approval_status = 'approved'
         AND $3::smallint BETWEEN s.class_from AND s.class_to
       RETURNING user_id`,
      [
        user.id,
        input.schoolId,
        input.classLevel,
        input.section,
        input.academicYear,
        input.dateOfBirth,
        input.studentIdNumber,
        input.guardianName,
        input.photoUrl ?? null,
        input.idCardUrl ?? null,
      ],
    );

    if (profileResult.rowCount === 0) {
      // School doesn't exist, isn't approved, or doesn't offer this class.
      await client.query('ROLLBACK');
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
      throw new AppError(409, 'An account with this email already exists');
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
