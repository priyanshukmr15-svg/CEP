import bcrypt from 'bcryptjs';
import { pool } from '../config/db.js';

// Board admins cannot sign up themselves: you create them with this script.
// Usage: npx tsx src/scripts/createBoardAdmin.ts <email> <password> <boardName> [fullName]
const [email, password, boardName, fullName = 'Board Admin'] = process.argv.slice(2);

if (!email || !password || !boardName) {
  console.error('Usage: npx tsx src/scripts/createBoardAdmin.ts <email> <password> <boardName> [fullName]');
  process.exit(1);
}

const client = await pool.connect();
try {
  await client.query('BEGIN');

  const board = await client.query<{ id: string }>('SELECT id FROM boards WHERE name = $1', [
    boardName,
  ]);
  const boardId = board.rows[0]?.id;
  if (!boardId) throw new Error(`Board "${boardName}" not found`);

  const passwordHash = await bcrypt.hash(password, 12);
  const user = await client.query<{ id: string }>(
    `INSERT INTO users (full_name, email, password_hash, role, is_verified)
     VALUES ($1, $2, $3, 'board_admin', true)
     RETURNING id`,
    [fullName, email.toLowerCase(), passwordHash],
  );
  const userId = user.rows[0]?.id;
  if (!userId) throw new Error('Could not create user');

  await client.query('INSERT INTO board_admins (user_id, board_id) VALUES ($1, $2)', [
    userId,
    boardId,
  ]);

  await client.query('COMMIT');
  console.log(`Board admin created: ${email} (board: ${boardName})`);
} catch (error) {
  await client.query('ROLLBACK');
  console.error(error);
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}