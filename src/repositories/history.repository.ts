import { pool } from '../config/db.js';

export type HistoryRow = {
  id: string;
  term_name: string;
  academic_year: string;
  school_name: string;
  child_name: string | null;
  submitted_at: Date;
};

export type HistoryAnswerRow = {
  category: string;
  question_text: string;
  answer_type: string;
  answer_bool: boolean | null;
  answer_number: number | null;
  answer_text: string | null;
  moderation_status: string;
};

const HISTORY_SELECT = `SELECT fs.id, c.name AS term_name, c.academic_year,
       s.name AS school_name, ch.full_name AS child_name, fs.submitted_at
FROM feedback_submissions fs
JOIN feedback_cycles c ON c.id = fs.cycle_id
JOIN schools s ON s.id = fs.school_id
LEFT JOIN children ch ON ch.id = fs.child_id`;

export async function listForUser(userId: string): Promise<HistoryRow[]> {
  const result = await pool.query<HistoryRow>(
    `${HISTORY_SELECT}
     WHERE fs.submitted_by = $1
     ORDER BY fs.submitted_at DESC`,
    [userId],
  );
  return result.rows;
}

// Only returns the submission if it belongs to this user.
export async function findOwn(userId: string, submissionId: string): Promise<HistoryRow | null> {
  const result = await pool.query<HistoryRow>(
    `${HISTORY_SELECT}
     WHERE fs.submitted_by = $1 AND fs.id = $2`,
    [userId, submissionId],
  );
  return result.rows[0] ?? null;
}

export async function listAnswers(submissionId: string): Promise<HistoryAnswerRow[]> {
  const result = await pool.query<HistoryAnswerRow>(
    `SELECT q.category, q.question_text, q.answer_type,
            a.answer_bool, a.answer_number, a.answer_text, a.moderation_status
     FROM feedback_answers a
     JOIN questions q ON q.id = a.question_id
     WHERE a.submission_id = $1
     ORDER BY q.sort_order`,
    [submissionId],
  );
  return result.rows;
}