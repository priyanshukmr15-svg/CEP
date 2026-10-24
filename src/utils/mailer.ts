import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

const transporter = nodemailer.createTransport({
  host: env.SMTP_HOST,
  port: env.SMTP_PORT,
  secure: env.SMTP_PORT === 465,
  ...(env.SMTP_USER ? { auth: { user: env.SMTP_USER, pass: env.SMTP_PASS } } : {}),
});

export async function sendOtpEmail(to: string, otp: string, purpose: string): Promise<void> {
  // DEV MODE: with no SMTP login configured, print the code in this terminal instead of emailing it.
  if (!env.SMTP_USER) {
    console.log(`[dev] OTP for ${to} (${purpose}): ${otp}`);
    return;
  }
  const subjects: Record<string, string> = {
    verify_account: 'Verify your SchoolVerify account',
    reset_password: 'Reset your SchoolVerify password',
    login: 'Your SchoolVerify login code',
  };
  await transporter.sendMail({
    from: env.SMTP_FROM,
    to,
    subject: subjects[purpose] ?? 'SchoolVerify OTP',
    text: `Your one-time code is: ${otp}\n\nIt expires in 10 minutes. Do not share it with anyone.`,
    html: `<p>Your one-time code is: <strong>${otp}</strong></p><p>It expires in 10 minutes. Do not share it with anyone.</p>`,
  });
}
