import bcrypt from 'bcryptjs';
import { AppError } from '../utils/AppError.js';
import { sendOtpEmail } from '../utils/mailer.js';
import * as otpRepository from '../repositories/otp.repository.js';
import * as userRepository from '../repositories/user.repository.js';

type OtpPurpose = 'verify_account' | 'reset_password';

/** Sends an OTP email to the user identified by email or phone. */
export async function sendOtp(identifier: string, purpose: OtpPurpose): Promise<void> {
  const user = await userRepository.findByIdentifier(identifier);
  // Deliberately vague: don't reveal whether the account exists.
  if (!user) return;

  const code = await otpRepository.createOtp(user.id, purpose);

  // We can only email if the user has an email address.
  if (user.email) {
    await sendOtpEmail(user.email, code, purpose);
  }
  // (SMS support can be added here later for phone-only users)
}

/** Verifies OTP and marks the account as verified. */
export async function verifyAccount(identifier: string, code: string): Promise<void> {
  const user = await userRepository.findByIdentifier(identifier);
  if (!user) throw new AppError(400, 'Invalid verification request');

  const valid = await otpRepository.verifyOtp(user.id, code, 'verify_account');
  if (!valid) throw new AppError(400, 'Invalid or expired verification code');

  await userRepository.markVerified(user.id);
}

/** Verifies OTP and resets the password in one step. */
export async function resetPassword(
  identifier: string,
  code: string,
  newPassword: string,
): Promise<void> {
  const user = await userRepository.findByIdentifier(identifier);
  if (!user) throw new AppError(400, 'Invalid reset request');

  const valid = await otpRepository.verifyOtp(user.id, code, 'reset_password');
  if (!valid) throw new AppError(400, 'Invalid or expired reset code');

  const passwordHash = await bcrypt.hash(newPassword, 12);
  await userRepository.updatePassword(user.id, passwordHash);
}

