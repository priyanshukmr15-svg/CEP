import { pool } from '../config/db.js';

export type TermSummary = {
  id: string;
  name: string;
  start_date: string;
};

export async function findLatestClosedTerms(): Promise<TermSummary[]> {
  const result = await pool.query<TermSummary>(
    `SELECT id, name, to_char(start_date, 'YYYY-MM-DD') AS start_date
     FROM feedback_cycles
     WHERE is_active = false
     ORDER BY feedback_cycles.start_date DESC
     LIMIT 2`,
  );
  return result.rows;
}

export async function findOpenQuestionId(schoolId: string, cycleId: string): Promise<string | null> {
  const result = await pool.query<{ id: string }>(
    `SELECT id
     FROM board_questions
     WHERE school_id = $1::uuid
       AND cycle_id = $2::uuid
       AND trigger = 'score_drop'
       AND answer IS NULL
     LIMIT 1`,
    [schoolId, cycleId],
  );
  return result.rows[0]?.id ?? null;
}

