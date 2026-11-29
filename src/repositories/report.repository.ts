import { pool } from '../config/db.js';

export type SchoolInfo = { id: string; name: string; city: string; board_name: string };
export type ClaimRow = { category: string; status: string; description: string | null };
export type RateRow = { category: string; positive: number; n: number };
export type ResponseCounts = { total: number; students: number };

// Turns an answer into a number between 0 and 1: yes = 1, no = 0, rating 1..5 = 0..1.
// N/A answers are excluded by the WHERE clause in every query that uses this expression.
const POSITIVE = `CASE
  WHEN q.answer_type = 'yes_no' THEN (CASE WHEN a.answer_bool THEN 1.0 ELSE 0.0 END)
  WHEN q.answer_type = 'rating' THEN (a.answer_number - 1) / 4.0
END`;

export async function findSchoolInfo(schoolId: string): Promise<SchoolInfo | null> {
  const result = await pool.query<SchoolInfo>(
    `SELECT s.id, s.name, s.city, b.name AS board_name
     FROM schools s
     JOIN boards b ON b.id = s.board_id
     WHERE s.id = $1`,
    [schoolId],
  );
  return result.rows[0] ?? null;
}

export async function countResponses(schoolId: string, cycleId: string): Promise<ResponseCounts> {
  // A submission counts only if the user gave at least one non-N/A answer.
  const result = await pool.query<ResponseCounts>(
    `SELECT count(DISTINCT fs.id)::int AS total,
            (count(DISTINCT fs.id) FILTER (WHERE fs.audience = 'student'))::int AS students
     FROM feedback_submissions fs
     JOIN feedback_answers a ON a.submission_id = fs.id
     WHERE fs.school_id = $1 AND fs.cycle_id = $2 AND fs.status = 'submitted'
       AND a.is_not_applicable = false`,
    [schoolId, cycleId],
  );
  return result.rows[0] ?? { total: 0, students: 0 };
}

// Average positive rate of all answers, grouped by score category or by facility.
// The column name comes from this fixed list, never from user input.
export async function positiveRates(
  schoolId: string,
  cycleId: string,
  by: 'score_category' | 'facility_category',
): Promise<RateRow[]> {
  const result = await pool.query<RateRow>(
    `SELECT q.${by} AS category,
            AVG(${POSITIVE})::float8 AS positive,
            COUNT(*)::int AS n
     FROM feedback_answers a
     JOIN feedback_submissions fs ON fs.id = a.submission_id
     JOIN questions q ON q.id = a.question_id
     WHERE fs.school_id = $1
       AND fs.cycle_id = $2
       AND fs.status = 'submitted'
       AND q.answer_type IN ('yes_no', 'rating')
       AND q.${by} IS NOT NULL
       AND a.is_not_applicable = false
     GROUP BY q.${by}`,
    [schoolId, cycleId],
  );
  return result.rows;
}

export async function listClaims(schoolId: string): Promise<ClaimRow[]> {
  const result = await pool.query<ClaimRow>(
    `SELECT category, status, description
     FROM school_facilities
     WHERE school_id = $1 AND category IS NOT NULL
     ORDER BY category`,
    [schoolId],
  );
  return result.rows;
}

type SchoolFilters = { boardId: string | null; board?: string | null; city: string | null };

// Only approved schools take part in overviews and rankings.
export async function listSchoolIds(filters: SchoolFilters): Promise<string[]> {
  const result = await pool.query<{ id: string }>(
    `SELECT s.id
     FROM schools s
     JOIN boards b ON b.id = s.board_id
     WHERE s.approval_status = 'approved'
       AND ($1::uuid IS NULL OR s.board_id = $1::uuid)
       AND ($2::text IS NULL OR s.city ILIKE $2::text)
       AND (
         $3::text IS NULL
         OR UPPER(b.name) = UPPER($3::text)
         OR ($3::text = 'GOVERNMENT' AND s.school_type = 'government')
       )
     ORDER BY s.name`,
    [filters.boardId, filters.city, filters.board ?? null],
  );
  return result.rows.map((r) => r.id);
}

export async function schoolBelongsToBoard(schoolId: string, boardId: string): Promise<boolean> {
  const result = await pool.query(
    'SELECT 1 FROM schools WHERE id = $1 AND board_id = $2',
    [schoolId, boardId],
  );
  return (result.rowCount ?? 0) > 0;
}
