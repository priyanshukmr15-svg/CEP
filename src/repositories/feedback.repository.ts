import { pool } from '../config/db.js';

export type QuestionRow = {
  id: string;
  category: string;
  question_text: string;
  answer_type: string;
  is_required: boolean;
  sort_order: number;
  allow_not_applicable: boolean;
  allows_photo: boolean;
  parent_question_id: string | null;
  show_when: string | null;
};

export type NewAnswer = {
  questionId: string;
  bool: boolean | null;
  number: number | null;
  text: string | null;
  moderation: 'not_needed' | 'pending';
  isNotApplicable: boolean;
};

type NewSubmission = {
  cycleId: string;
  schoolId: string;
  audience: 'student' | 'parent';
  submittedBy: string;
  childId: string | null;
  answers: NewAnswer[];
  attachments: { questionId: string; attachmentId: string }[];
};

export async function findActiveCycle() {
  const result = await pool.query<{ id: string; name: string; academic_year: string }>(
    'SELECT id, name, academic_year FROM feedback_cycles WHERE is_active = true LIMIT 1',
  );
  return result.rows[0] ?? null;
}

export async function findCycleById(id: string) {
  const result = await pool.query<{ id: string; name: string; end_date: string; is_active: boolean }>(
    `SELECT id, name, to_char(end_date,'YYYY-MM-DD') AS end_date, is_active
     FROM feedback_cycles WHERE id = $1`,
    [id],
  );
  return result.rows[0] ?? null;
}

export async function listQuestions(audience: string): Promise<QuestionRow[]> {
  const result = await pool.query<QuestionRow>(
    `SELECT id, category, question_text, answer_type, is_required, sort_order,
            allow_not_applicable, allows_photo, parent_question_id, show_when
     FROM questions
     WHERE audience = $1 AND is_active = true
     ORDER BY sort_order`,
    [audience],
  );
  return result.rows;
}

// Only students whose profile was approved may submit feedback.
export async function findApprovedStudentSchoolId(userId: string): Promise<string | null> {
  const result = await pool.query<{ school_id: string }>(
    `SELECT school_id FROM student_profiles
     WHERE user_id = $1 AND approval_status = 'approved'`,
    [userId],
  );
  return result.rows[0]?.school_id ?? null;
}

// The child must belong to this parent and be approved.
export async function findApprovedChildSchoolId(
  parentId: string,
  childId: string,
): Promise<string | null> {
  const result = await pool.query<{ school_id: string }>(
    `SELECT school_id FROM children
     WHERE id = $1 AND parent_id = $2 AND approval_status = 'approved'`,
    [childId, parentId],
  );
  return result.rows[0]?.school_id ?? null;
}

// Verify attachment belongs to user and is not already linked to a submission.
export async function findUnlinkedAttachment(
  attachmentId: string,
  userId: string,
): Promise<boolean> {
  const result = await pool.query(
    `SELECT 1 FROM feedback_attachments
     WHERE id = $1 AND uploader_user_id = $2 AND submission_id IS NULL`,
    [attachmentId, userId],
  );
  return (result.rowCount ?? 0) > 0;
}

// Saves the submission and all its answers together, or nothing at all.
export async function createSubmission(input: NewSubmission): Promise<string> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const submission = await client.query<{ id: string }>(
      `INSERT INTO feedback_submissions (cycle_id, school_id, audience, submitted_by, child_id)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id`,
      [input.cycleId, input.schoolId, input.audience, input.submittedBy, input.childId],
    );
    const submissionId = submission.rows[0]?.id;
    if (!submissionId) throw new Error('Insert returned no submission id');

    for (const a of input.answers) {
      await client.query(
        `INSERT INTO feedback_answers
           (submission_id, question_id, answer_bool, answer_number, answer_text,
            moderation_status, is_not_applicable)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [submissionId, a.questionId, a.bool, a.number, a.text, a.moderation, a.isNotApplicable],
      );
    }

    // Link attachments to this submission + question.
    for (const att of input.attachments) {
      await client.query(
        `UPDATE feedback_attachments
         SET submission_id = $1, question_id = $2
         WHERE id = $3 AND uploader_user_id = $4 AND submission_id IS NULL`,
        [submissionId, att.questionId, att.attachmentId, input.submittedBy],
      );
    }

    await client.query('COMMIT');
    return submissionId;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export type AttachmentRow = {
  id: string;
  storage_key: string;
  mime_type: string;
  size_bytes: number;
};

export async function createAttachment(input: {
  userId: string;
  storageKey: string;
  mimeType: string;
  sizeBytes: number;
}): Promise<AttachmentRow> {
  const result = await pool.query<AttachmentRow>(
    `INSERT INTO feedback_attachments (uploader_user_id, storage_key, mime_type, size_bytes)
     VALUES ($1, $2, $3, $4)
     RETURNING id, storage_key, mime_type, size_bytes`,
    [input.userId, input.storageKey, input.mimeType, input.sizeBytes],
  );
  const row = result.rows[0];
  if (!row) throw new Error('Attachment insert returned no row');
  return row;
}

// Count photo attachments for each answer in a submission (for history display).
export async function countAttachments(submissionId: string): Promise<Map<string, number>> {
  const result = await pool.query<{ question_id: string; cnt: number }>(
    `SELECT question_id, count(*)::int AS cnt
     FROM feedback_attachments
     WHERE submission_id = $1 AND question_id IS NOT NULL
     GROUP BY question_id`,
    [submissionId],
  );
  const map = new Map<string, number>();
  for (const row of result.rows) map.set(row.question_id, row.cnt);
  return map;
}
