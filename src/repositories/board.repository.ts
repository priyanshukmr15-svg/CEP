import { pool } from '../config/db.js';

export type BoardRow = { id: string; name: string; full_name: string | null };

export async function listBoards(): Promise<BoardRow[]> {
  const result = await pool.query<BoardRow>(
    'SELECT id, name, full_name FROM boards ORDER BY name',
  );
  return result.rows;
}