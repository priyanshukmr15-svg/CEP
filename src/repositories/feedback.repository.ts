import { pool } from '../config/db.js';

export type QuestionRow = {
  id: string;
  category: string;
  question_text: string;
  answer_type: string;
  is_required: boolean;
  sort_order: number;
};

export type NewAnswer = {
  questionId: string;
  bool: boolean | null;
  number: number | null;
  text: string | null;
  moderation: 'not_needed' | 'pending';
};

type NewSubmission = {
  cycleId: string;
  schoolId: string;
  audience: 'student' | 'parent';
  submittedBy: string;
  childId: string | null;
  answers: NewAnswer[];
};

export async function findActiveCycle() {
  const result = await pool.query<{ id: string; name: string; academic_year: string }>(
    'SELECT id, name, academic_year FROM feedback_cycles WHERE is_active = true LIMIT 1',
  );
  return result.rows[0] ?? null;
}

export async function listQuestions(audience: string): Promise<QuestionRow[]> {
  const result = await pool.query<QuestionRow>(
    `SELECT id, category, question_text, answer_type, is_required, sort_order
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
           (submission_id, question_id, answer_bool, answer_number, answer_text, moderation_status)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [submissionId, a.questionId, a.bool, a.number, a.text, a.moderation],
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