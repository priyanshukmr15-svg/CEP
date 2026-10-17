import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';
import { isUniqueViolation } from '../utils/dbErrors.js';
import * as userRepository from '../repositories/user.repository.js';
import type { UserRow } from '../repositories/user.repository.js';
import type { LoginInput, RegisterInput } from '../validators/auth.validators.js';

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

export async function login(input: LoginInput) {
  const user = await userRepository.findByIdentifier(input.identifier);
  const passwordMatches = user ? await bcrypt.compare(input.password, user.password_hash) : false;

  // Same message for "no such user" and "wrong password", so attackers can't
  // find out which emails are registered.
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