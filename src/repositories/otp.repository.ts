import crypto from 'crypto';
import { pool } from '../config/db.js';

export function hashOtp(code: string): string {
  return crypto.createHash('sha256').update(code).digest('hex');
}

/** Generates a cryptographically random 6-digit OTP string. */
export function generateOtp(): string {
  // Random number 100000–999999 (always 6 digits)
  return String(100000 + (crypto.randomInt(900000)));
}

type OtpPurpose = 'verify_account' | 'login' | 'reset_password';

export async function createOtp(
  userId: string,
  purpose: OtpPurpose,
  ttlMinutes = 10,
): Promise<string> {
  // Invalidate any existing unused OTPs for the same user+purpose before creating a new one
  await pool.query(
    `UPDATE otp_codes SET used_at = now()
     WHERE user_id = $1 AND purpose = $2 AND used_at IS NULL`,
    [userId, purpose],
  );

  const code = generateOtp();
  const hash = hashOtp(code);
  const expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000);

  await pool.query(
    `INSERT INTO otp_codes (user_id, code_hash, purpose, expires_at)
     VALUES ($1, $2, $3, $4)`,
    [userId, hash, purpose, expiresAt],
  );

  return code; // raw code — caller sends it via email
}

/**
 * Validates an OTP. On success marks it as used. On failure increments the attempt counter.
 * Returns true if valid, false otherwise.
 * Automatically blocks after 5 failed attempts.
 */
export async function verifyOtp(
  userId: string,
  code: string,
  purpose: OtpPurpose,
): Promise<boolean> {
  const hash = hashOtp(code);

  // Find the most recent valid (unused, unexpired, <5 attempts) OTP
  const result = await pool.query<{ id: string }>(
    `SELECT id FROM otp_codes
     WHERE user_id = $1
       AND purpose = $2
       AND used_at IS NULL
       AND expires_at > now()
       AND attempts < 5
     ORDER BY created_at DESC
     LIMIT 1`,
    [userId, purpose],
  );

  const row = result.rows[0];
  if (!row) return false;

  // Check if the hash matches
  const matchResult = await pool.query<{ matches: boolean }>(
    `SELECT (code_hash = $1) AS matches FROM otp_codes WHERE id = $2`,
    [hash, row.id],
  );
  const matches = matchResult.rows[0]?.matches ?? false;

  if (matches) {
    await pool.query(`UPDATE otp_codes SET used_at = now() WHERE id = $1`, [row.id]);
    return true;
  } else {
    await pool.query(`UPDATE otp_codes SET attempts = attempts + 1 WHERE id = $1`, [row.id]);
    return false;
  }
}

