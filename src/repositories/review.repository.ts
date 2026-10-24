import { pool } from '../config/db.js';

// Which schools a reviewer may see: one school (school admin) or a whole board (board admin).
export type ReviewScope = { schoolId: string | null; boardId: string | null };

export type ReviewItem = {
  id: string;
  full_name: string;
  class_level: number;
  section: string | null;
  academic_year: string;
  date_of_birth: string | null;
  student_id_number: string | null;
  guardian_name: string | null;
  photo_url: string | null;
  id_card_url: string | null;
  approval_status: string;
  rejection_reason: string | null;
  created_at: Date;
  school_name: string;
};

export async function findSchoolAdminScope(userId: string): Promise<ReviewScope | null> {
  const result = await pool.query<{ school_id: string }>(
    'SELECT school_id FROM school_admins WHERE user_id = $1',
    [userId],
  );
  const row = result.rows[0];
  return row ? { schoolId: row.school_id, boardId: null } : null;
}

export async function findBoardAdminScope(userId: string): Promise<ReviewScope | null> {
  const result = await pool.query<{ board_id: string }>(
    'SELECT board_id FROM board_admins WHERE user_id = $1',
    [userId],
  );
  const row = result.rows[0];
  return row ? { schoolId: null, boardId: row.board_id } : null;
}

export async function listStudents(scope: ReviewScope, status: string): Promise<ReviewItem[]> {
  const result = await pool.query<ReviewItem>(
    `SELECT sp.user_id          AS id,
            u.full_name,
            sp.class_level,
            sp.section,
            sp.academic_year,
            sp.date_of_birth::text  AS date_of_birth,
            sp.student_id_number,
            sp.guardian_name,
            sp.photo_url,
            sp.id_card_url,
            sp.approval_status,
            sp.rejection_reason,
            sp.created_at,
            s.name              AS school_name
     FROM student_profiles sp
     JOIN users u ON u.id = sp.user_id
     JOIN schools s ON s.id = sp.school_id
     WHERE ($1::uuid IS NULL OR sp.school_id = $1::uuid)
       AND ($2::uuid IS NULL OR s.board_id   = $2::uuid)
       AND sp.approval_status = $3::text
     ORDER BY sp.created_at
     LIMIT 100`,
    [scope.schoolId, scope.boardId, status],
  );
  return result.rows;
}

// Note: the parent's identity is deliberately NOT selected here.
export async function listChildren(scope: ReviewScope, status: string): Promise<ReviewItem[]> {
  const result = await pool.query<ReviewItem>(
    `SELECT c.id, c.full_name, c.class_level, c.academic_year,
            c.approval_status, c.rejection_reason, c.created_at,
            s.name AS school_name
     FROM children c
     JOIN schools s ON s.id = c.school_id
     WHERE ($1::uuid IS NULL OR c.school_id = $1::uuid)
       AND ($2::uuid IS NULL OR s.board_id = $2::uuid)
       AND c.approval_status = $3::text
     ORDER BY c.created_at
     LIMIT 100`,
    [scope.schoolId, scope.boardId, status],
  );
  return result.rows;
}

type Kind = 'student' | 'child';

// Table and column names come from this fixed map (never from user input),
// which is why it is safe to place them directly in the SQL text.
const TARGETS = {
  student: { table: 'student_profiles', idColumn: 'user_id' },
  child: { table: 'children', idColumn: 'id' },
} as const;

type Decision = {
  id: string;
  scope: ReviewScope;
  decision: 'approved' | 'rejected';
  reason: string | null;
  reviewerId: string;
  onlyPending: boolean;
};

// Returns true if a row was updated (found, inside the reviewer's scope, and allowed).
export async function decide(kind: Kind, input: Decision): Promise<boolean> {
  const { table, idColumn } = TARGETS[kind];
  const result = await pool.query(
    `UPDATE ${table} p
     SET approval_status = $4::text,
         reviewed_by = $5::uuid,
         reviewed_at = now(),
         rejection_reason = $6::text
     FROM schools s
     WHERE p.${idColumn} = $1::uuid
       AND s.id = p.school_id
       AND ($2::uuid IS NULL OR p.school_id = $2::uuid)
       AND ($3::uuid IS NULL OR s.board_id = $3::uuid)
       AND ($7::boolean = false OR p.approval_status = 'pending')`,
    [
      input.id,
      input.scope.schoolId,
      input.scope.boardId,
      input.decision,
      input.reviewerId,
      input.reason,
      input.onlyPending,
    ],
  );
  return (result.rowCount ?? 0) > 0;
}