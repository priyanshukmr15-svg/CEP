import { pool } from '../config/db.js';

export type PendingComment = {
  submission_id: string;
  question_id: string;
  answer_text: string;
  school_name: string;
  audience: string;
};

// Note: who wrote the comment is deliberately NOT selected.
export async function listPending(boardId: string): Promise<PendingComment[]> {
  const result = await pool.query<PendingComment>(
    `SELECT a.submission_id, a.question_id, a.answer_text, s.name AS school_name, fs.audience
     FROM feedback_answers a
     JOIN feedback_submissions fs ON fs.id = a.submission_id
     JOIN schools s ON s.id = fs.school_id
     WHERE a.moderation_status = 'pending'
       AND a.answer_text IS NOT NULL
       AND a.is_not_applicable = false
       AND s.board_id = $1
     ORDER BY fs.submitted_at
     LIMIT 50`,
    [boardId],
  );
  return result.rows;
}

type CommentDecision = {
  submissionId: string;
  questionId: string;
  boardId: string;
  decision: 'approved' | 'rejected';
  reason: string | null;
};

// Only pending comments of schools under the admin's own board can be decided.
export async function decide(input: CommentDecision): Promise<boolean> {
  const result = await pool.query(
    `UPDATE feedback_answers a
     SET moderation_status = $3::text,
         comment_rejection_reason = $5::text
     FROM feedback_submissions fs, schools s
     WHERE a.submission_id = $1::uuid
       AND a.question_id = $2::uuid
       AND fs.id = a.submission_id
       AND s.id = fs.school_id
       AND s.board_id = $4::uuid
       AND a.moderation_status = 'pending'`,
    [input.submissionId, input.questionId, input.decision, input.boardId, input.reason],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function listApproved(schoolId: string, cycleId: string): Promise<string[]> {
  const result = await pool.query<{ answer_text: string }>(
    `SELECT a.answer_text
     FROM feedback_answers a
     JOIN feedback_submissions fs ON fs.id = a.submission_id
     WHERE fs.school_id = $1
       AND fs.cycle_id = $2
       AND a.moderation_status = 'approved'
       AND a.answer_text IS NOT NULL
       AND a.is_not_applicable = false
     ORDER BY fs.submitted_at DESC
     LIMIT 20`,
    [schoolId, cycleId],
  );
  return result.rows.map((r) => r.answer_text);
}

// Find who submitted so we can notify them.
export async function findSubmitterIdForAnswer(
  submissionId: string,
  questionId: string,
): Promise<string | null> {
  const result = await pool.query<{ submitted_by: string }>(
    `SELECT fs.submitted_by FROM feedback_submissions fs
     JOIN feedback_answers a ON a.submission_id = fs.id
     WHERE fs.id = $1 AND a.question_id = $2
     LIMIT 1`,
    [submissionId, questionId],
  );
  return result.rows[0]?.submitted_by ?? null;
}
