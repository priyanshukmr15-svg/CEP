import crypto from 'crypto';
import { pool } from '../config/db.js';

// Hashes a raw opaque token string so we never store the real value.
export function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

export async function createRefreshToken(userId: string, expiresInSeconds: number): Promise<string> {
  const raw = crypto.randomBytes(40).toString('hex');
  const hash = hashToken(raw);
  const expiresAt = new Date(Date.now() + expiresInSeconds * 1000);
  await pool.query(
    `INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES ($1, $2, $3)`,
    [userId, hash, expiresAt],
  );
  return raw; // we return the raw token; only the hash lives in DB
}

export async function findAndRevokeRefreshToken(
  raw: string,
): Promise<{ user_id: string } | null> {
  const hash = hashToken(raw);
  const result = await pool.query<{ user_id: string }>(
    `UPDATE refresh_tokens
     SET revoked_at = now()
     WHERE token_hash = $1
       AND revoked_at IS NULL
       AND expires_at > now()
     RETURNING user_id`,
    [hash],
  );
  return result.rows[0] ?? null;
}

export async function revokeRefreshToken(raw: string): Promise<boolean> {
  const hash = hashToken(raw);
  const result = await pool.query(
    `UPDATE refresh_tokens SET revoked_at = now()
     WHERE token_hash = $1 AND revoked_at IS NULL`,
    [hash],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function revokeAllUserRefreshTokens(userId: string): Promise<number> {
  const result = await pool.query(
    `UPDATE refresh_tokens SET revoked_at = now()
     WHERE user_id = $1 AND revoked_at IS NULL`,
    [userId],
  );
  return result.rowCount ?? 0;
}


