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
  question_id: string;
  category: string;
  question_text: string;
  answer_type: string;
  answer_bool: boolean | null;
  answer_number: number | null;
  answer_text: string | null;
  moderation_status: string;
  comment_rejection_reason: string | null;
  is_not_applicable: boolean;
  photo_count: number;
  parent_question_id: string | null;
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
    `SELECT q.id AS question_id, q.category, q.question_text, q.answer_type,
            a.answer_bool, a.answer_number, a.answer_text, a.moderation_status,
            a.comment_rejection_reason, a.is_not_applicable,
            q.parent_question_id,
            (SELECT count(*)::int FROM feedback_attachments fa
             WHERE fa.submission_id = a.submission_id
               AND fa.question_id = a.question_id) AS photo_count
     FROM feedback_answers a
     JOIN questions q ON q.id = a.question_id
     WHERE a.submission_id = $1
     ORDER BY q.sort_order`,
    [submissionId],
  );
  return result.rows;
}

// The two most recent cycle IDs in which the user (or their child) submitted.
export type CompareSubmission = {
  submission_id: string;
  cycle_id: string;
  cycle_name: string;
  cycle_start: string;
};

export async function findLastTwoSubmissions(
  userId: string,
  childId: string | null,
): Promise<CompareSubmission[]> {
  const result = await pool.query<CompareSubmission>(
    `SELECT fs.id AS submission_id, fc.id AS cycle_id,
            fc.name AS cycle_name, to_char(fc.start_date,'YYYY-MM-DD') AS cycle_start
     FROM feedback_submissions fs
     JOIN feedback_cycles fc ON fc.id = fs.cycle_id
     WHERE fs.submitted_by = $1
       AND ($2::uuid IS NULL OR fs.child_id = $2::uuid)
     ORDER BY fc.start_date DESC
     LIMIT 2`,
    [userId, childId],
  );
  return result.rows;
}

// Answers for a single submission used by the compare calculation (rating + yes_no only, not N/A).
export type CompareAnswerRow = {
  score_category: string | null;
  answer_type: string;
  answer_bool: boolean | null;
  answer_number: number | null;
};

export async function listScoringAnswers(submissionId: string): Promise<CompareAnswerRow[]> {
  const result = await pool.query<CompareAnswerRow>(
    `SELECT q.score_category, q.answer_type, a.answer_bool, a.answer_number
     FROM feedback_answers a
     JOIN questions q ON q.id = a.question_id
     WHERE a.submission_id = $1
       AND q.answer_type IN ('yes_no','rating')
       AND q.score_category IS NOT NULL
       AND a.is_not_applicable = false`,
    [submissionId],
  );
  return result.rows;
}
