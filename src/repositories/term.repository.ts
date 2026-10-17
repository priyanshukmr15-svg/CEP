import { pool } from '../config/db.js';

export type TermRow = {
  id: string;
  name: string;
  academic_year: string;
  term_number: number;
  start_date: string;
  end_date: string;
  is_active: boolean;
};

const TERM_COLUMNS = `id, name, academic_year, term_number,
  to_char(start_date, 'YYYY-MM-DD') AS start_date,
  to_char(end_date, 'YYYY-MM-DD') AS end_date,
  is_active`;

export async function listTerms(): Promise<TermRow[]> {
  const result = await pool.query<TermRow>(
    `SELECT ${TERM_COLUMNS} FROM feedback_cycles ORDER BY feedback_cycles.start_date DESC`,
  );
  return result.rows;
}

type NewTerm = {
  name: string;
  academicYear: string;
  termNumber: number;
  startDate: string;
  endDate: string;
};

export async function createTerm(input: NewTerm): Promise<TermRow> {
  const result = await pool.query<TermRow>(
    `INSERT INTO feedback_cycles (name, academic_year, term_number, start_date, end_date)
     VALUES ($1, $2, $3, $4::date, $5::date)
     RETURNING ${TERM_COLUMNS}`,
    [input.name, input.academicYear, input.termNumber, input.startDate, input.endDate],
  );
  const row = result.rows[0];
  if (!row) throw new Error('Insert returned no row');
  return row;
}

// Exactly one term is active at a time: switch them in one transaction.
export async function activateTerm(id: string): Promise<boolean> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const exists = await client.query('SELECT 1 FROM feedback_cycles WHERE id = $1', [id]);
    if ((exists.rowCount ?? 0) === 0) {
      await client.query('ROLLBACK');
      return false;
    }
    await client.query('UPDATE feedback_cycles SET is_active = false WHERE is_active = true');
    await client.query('UPDATE feedback_cycles SET is_active = true WHERE id = $1', [id]);
    await client.query('COMMIT');
    return true;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

// The most recent term that started before the given one (used for comparisons).
export async function findPreviousCycle(cycleId: string): Promise<{ id: string; name: string } | null> {
  const result = await pool.query<{ id: string; name: string }>(
    `SELECT c.id, c.name
     FROM feedback_cycles c
     JOIN feedback_cycles cur ON cur.id = $1
     WHERE c.start_date < cur.start_date
     ORDER BY c.start_date DESC
     LIMIT 1`,
    [cycleId],
  );
  return result.rows[0] ?? null;
}