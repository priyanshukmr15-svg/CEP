import bcrypt from 'bcryptjs';
import { pool } from '../config/db.js';

// Applies the database changes for school approval and term management.
// Safe to run more than once.

const statements = [
  // Existing schools become "approved" so nothing disappears...
  `ALTER TABLE schools ADD COLUMN IF NOT EXISTS approval_status TEXT NOT NULL DEFAULT 'approved'`,
  // ...and every NEW school starts as "pending".
  `ALTER TABLE schools ALTER COLUMN approval_status SET DEFAULT 'pending'`,
  `ALTER TABLE schools ADD COLUMN IF NOT EXISTS reviewed_by UUID REFERENCES users(id)`,
  `ALTER TABLE schools ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ`,
  `ALTER TABLE schools ADD COLUMN IF NOT EXISTS rejection_reason TEXT`,
  // Only one feedback term can be active at a time.
  `CREATE UNIQUE INDEX IF NOT EXISTS one_active_cycle ON feedback_cycles (is_active) WHERE is_active`,
];

try {
  for (const sql of statements) {
    await pool.query(sql);
  }
  console.log('Database updated: school approval columns and one-active-term rule');

  // The platform admin manages terms (password: password123)
  const hash = await bcrypt.hash('password123', 10);
  const created = await pool.query(
    `INSERT INTO users (full_name, email, password_hash, role, is_verified)
     VALUES ('Platform Admin', 'platform.admin@example.com', $1, 'platform_admin', true)
     ON CONFLICT (email) DO NOTHING`,
    [hash],
  );
  console.log(
    (created.rowCount ?? 0) > 0
      ? 'Platform admin created: platform.admin@example.com'
      : 'Platform admin already exists',
  );
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await pool.end();
}