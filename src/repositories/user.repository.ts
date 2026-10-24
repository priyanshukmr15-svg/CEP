import { pool } from '../config/db.js';

export type UserRole =
  | 'student'
  | 'parent'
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

export async function createUser(input: NewUser): Promise<UserRow> {
  const result = await pool.query<UserRow>(
    `INSERT INTO users (full_name, email, phone, password_hash, role)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING *`,
    [input.fullName, input.email, input.phone, input.passwordHash, input.role],
  );
  const user = result.rows[0];
  if (!user) throw new Error('Insert returned no row');
  return user;
}

export async function findByIdentifier(identifier: string): Promise<UserRow | null> {
  const result = await pool.query<UserRow>(
    'SELECT * FROM users WHERE email = $1 OR phone = $1',
    [identifier],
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