import type { Request, Response } from 'express';
import { z } from 'zod';
import * as otpService from '../services/otp.service.js';

const sendOtpSchema = z.object({
  identifier: z.string().trim().toLowerCase().min(3),
  purpose: z.enum(['verify_account', 'reset_password']),
});

const verifyAccountSchema = z.object({
  identifier: z.string().trim().toLowerCase().min(3),
  code: z.string().trim().length(6),
});

const resetPasswordSchema = z.object({
  identifier: z.string().trim().toLowerCase().min(3),
  code: z.string().trim().length(6),
  newPassword: z.string().min(8).max(72),
});

export async function sendOtp(req: Request, res: Response) {
  const { identifier, purpose } = sendOtpSchema.parse(req.body);
  await otpService.sendOtp(identifier, purpose);
  // Always respond the same way: don't reveal whether the account exists.
  res.json({ status: 'success', data: { message: 'If an account exists, a code has been sent.' } });
}

export async function verifyAccount(req: Request, res: Response) {
  const { identifier, code } = verifyAccountSchema.parse(req.body);
  await otpService.verifyAccount(identifier, code);
  res.json({ status: 'success', data: { message: 'Account verified successfully.' } });
}

export async function resetPassword(req: Request, res: Response) {
  const { identifier, code, newPassword } = resetPasswordSchema.parse(req.body);
  await otpService.resetPassword(identifier, code, newPassword);
  res.json({ status: 'success', data: { message: 'Password reset successfully.' } });
}

