import type { PoolClient } from 'pg';
import { pool } from '../config/db.js';

export type UserRole =
  | 'student'
  | 'school_admin'
  | 'board_admin'
  | 'verifier'
  | 'platform_admin';

// Shape of a row in the "users" table (column names match the database)
export type UserRow = {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  password_hash: string;
  role: UserRole;
  is_verified: boolean;
  created_at: Date;
};

type NewUser = {
  fullName: string;
  email: string | null;
  phone: string | null;
  passwordHash: string;
  role: UserRole;
};

export async function createUser(input: NewUser, client?: PoolClient): Promise<UserRow> {
  const db = client ?? pool;
  const email = input.email ? input.email.trim().toLowerCase() || null : null;
  const phone = input.phone ? input.phone.trim() || null : null;

  const result = await db.query<UserRow>(
    `INSERT INTO users (full_name, email, phone, password_hash, role)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING *`,
    [input.fullName, email, phone, input.passwordHash, input.role],
  );
  const user = result.rows[0];
  if (!user) throw new Error('Insert returned no row');
  return user;
}

export async function findByIdentifier(identifier: string): Promise<UserRow | null> {
  const normalized = identifier.trim().toLowerCase();
  const result = await pool.query<UserRow>(
    'SELECT * FROM users WHERE email = $1 OR phone = $1',
    [normalized],
  );
  return result.rows[0] ?? null;
}

export async function findById(id: string): Promise<UserRow | null> {
  const result = await pool.query<UserRow>('SELECT * FROM users WHERE id = $1', [id]);
  return result.rows[0] ?? null;
}

export async function markVerified(id: string): Promise<void> {
  await pool.query('UPDATE users SET is_verified = true WHERE id = $1', [id]);
}

export async function updatePassword(id: string, passwordHash: string): Promise<void> {
  await pool.query('UPDATE users SET password_hash = $2 WHERE id = $1', [id, passwordHash]);
}