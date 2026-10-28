import { pool } from '../config/db.js';

export type BoardQuestionRow = {
  id: string;
  school_id: string;
  school_name: string;
  trigger: 'report' | 'score_drop' | 'general';
  report_id: string | null;
  cycle_id: string | null;
  asked_by: string;
  question: string;
  due_at: Date;
  answer: string | null;
  answered_by: string | null;
  answered_at: Date | null;
  created_at: Date;
  status: 'open' | 'answered' | 'no_response';
};

const STATUS_EXPR = `
  CASE
    WHEN bq.answer IS NOT NULL THEN 'answered'
    WHEN bq.due_at < now() THEN 'no_response'
    ELSE 'open'
  END
`;

const QUESTION_COLUMNS = `
  bq.id,
  bq.school_id,
  s.name AS school_name,
  bq.trigger,
  bq.report_id,
  bq.cycle_id,
  bq.asked_by,
  bq.question,
  bq.due_at,
  bq.answer,
  bq.answered_by,
  bq.answered_at,
  bq.created_at,
  ${STATUS_EXPR} AS status
`;

export async function createQuestion(input: {
  schoolId: string;
  trigger: 'report' | 'score_drop' | 'general';
  reportId: string | null;
  cycleId: string | null;
  askedBy: string;
  question: string;
}): Promise<BoardQuestionRow> {
  const result = await pool.query<BoardQuestionRow>(
    `WITH ins AS (
       INSERT INTO board_questions (school_id, trigger, report_id, cycle_id, asked_by, question)
       VALUES ($1::uuid, $2::text, $3::uuid, $4::uuid, $5::uuid, $6::text)
       RETURNING *
     )
     SELECT
       ins.id,
       ins.school_id,
       s.name AS school_name,
       ins.trigger,
       ins.report_id,
       ins.cycle_id,
       ins.asked_by,
       ins.question,
       ins.due_at,
       ins.answer,
       ins.answered_by,
       ins.answered_at,
       ins.created_at,
       'open'::text AS status
     FROM ins
     JOIN schools s ON s.id = ins.school_id`,
    [
      input.schoolId,
      input.trigger,
      input.reportId ?? null,
      input.cycleId ?? null,
      input.askedBy,
      input.question,
    ],
  );
  const row = result.rows[0];
  if (!row) throw new Error('Insert question returned no row');
  return row;
}

export async function listForBoard(
  boardId: string,
  status?: 'open' | 'answered' | 'no_response',
): Promise<BoardQuestionRow[]> {
  const params: unknown[] = [boardId];
  let filter = '';
  if (status) {
    params.push(status);
    filter = `AND (${STATUS_EXPR}) = $2`;
  }
  const result = await pool.query<BoardQuestionRow>(
    `SELECT ${QUESTION_COLUMNS}
     FROM board_questions bq
     JOIN schools s ON s.id = bq.school_id
     WHERE s.board_id = $1::uuid ${filter}
     ORDER BY bq.created_at DESC`,
    params,
  );
  return result.rows;
}

export async function listForSchool(schoolId: string): Promise<BoardQuestionRow[]> {
  const result = await pool.query<BoardQuestionRow>(
    `SELECT ${QUESTION_COLUMNS}
     FROM board_questions bq
     JOIN schools s ON s.id = bq.school_id
     WHERE bq.school_id = $1::uuid
     ORDER BY bq.created_at DESC`,
    [schoolId],
  );
  return result.rows;
}

export async function findQuestionForSchool(
  questionId: string,
  schoolId: string,
): Promise<BoardQuestionRow | null> {
  const result = await pool.query<BoardQuestionRow>(
    `SELECT ${QUESTION_COLUMNS}
     FROM board_questions bq
     JOIN schools s ON s.id = bq.school_id
     WHERE bq.id = $1::uuid AND bq.school_id = $2::uuid`,
    [questionId, schoolId],
  );
  return result.rows[0] ?? null;
}

export async function answerQuestion(input: {
  questionId: string;
  schoolId: string;
  answer: string;
  answeredBy: string;
}): Promise<BoardQuestionRow | null> {
  const result = await pool.query<BoardQuestionRow>(
    `WITH upd AS (
       UPDATE board_questions
       SET answer = $3::text,
           answered_by = $4::uuid,
           answered_at = now()
       WHERE id = $1::uuid AND school_id = $2::uuid AND answer IS NULL
       RETURNING *
     )
     SELECT
       upd.id,
       upd.school_id,
       s.name AS school_name,
       upd.trigger,
       upd.report_id,
       upd.cycle_id,
       upd.asked_by,
       upd.question,
       upd.due_at,
       upd.answer,
       upd.answered_by,
       upd.answered_at,
       upd.created_at,
       'answered'::text AS status
     FROM upd
     JOIN schools s ON s.id = upd.school_id`,
    [input.questionId, input.schoolId, input.answer, input.answeredBy],
  );
  return result.rows[0] ?? null;
}

export async function findReportSchool(
  reportId: string,
  boardId: string,
): Promise<{ schoolId: string; schoolName: string } | null> {
  const result = await pool.query<{ school_id: string; school_name: string }>(
    `SELECT r.school_id, s.name AS school_name
     FROM safety_reports r
     JOIN schools s ON s.id = r.school_id
     WHERE r.id = $1::uuid AND s.board_id = $2::uuid`,
    [reportId, boardId],
  );
  const row = result.rows[0];
  return row ? { schoolId: row.school_id, schoolName: row.school_name } : null;
}

export async function checkSchoolBelongsToBoard(
  schoolId: string,
  boardId: string,
): Promise<{ schoolId: string; schoolName: string } | null> {
  const result = await pool.query<{ id: string; name: string }>(
    `SELECT id, name FROM schools WHERE id = $1::uuid AND board_id = $2::uuid`,
    [schoolId, boardId],
  );
  const row = result.rows[0];
  return row ? { schoolId: row.id, schoolName: row.name } : null;
}

