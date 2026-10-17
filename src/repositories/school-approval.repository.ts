import { pool } from '../config/db.js';

export type PendingSchool = {
  id: string;
  name: string;
  udise_code: string;
  city: string;
  district: string;
  state: string;
  school_type: string;
  class_from: number;
  class_to: number;
  created_at: Date;
  admin_name: string | null;
  admin_email: string | null;
};

export async function listByStatus(boardId: string, status: string): Promise<PendingSchool[]> {
  const result = await pool.query<PendingSchool>(
    `SELECT s.id, s.name, s.udise_code, s.city, s.district, s.state, s.school_type,
            s.class_from, s.class_to, s.created_at,
            u.full_name AS admin_name, u.email AS admin_email
     FROM schools s
     LEFT JOIN school_admins sa ON sa.school_id = s.id
     LEFT JOIN users u ON u.id = sa.user_id
     WHERE s.board_id = $1 AND s.approval_status = $2
     ORDER BY s.created_at
     LIMIT 100`,
    [boardId, status],
  );
  return result.rows;
}

type SchoolDecision = {
  id: string;
  boardId: string;
  decision: 'approved' | 'rejected';
  reason: string | null;
  reviewerId: string;
};

// A board admin can only decide on schools registered under their own board.
export async function decide(input: SchoolDecision): Promise<boolean> {
  const result = await pool.query(
    `UPDATE schools
     SET approval_status = $3::text,
         reviewed_by = $4::uuid,
         reviewed_at = now(),
         rejection_reason = $5::text
     WHERE id = $1::uuid AND board_id = $2::uuid`,
    [input.id, input.boardId, input.decision, input.reviewerId, input.reason],
  );
  return (result.rowCount ?? 0) > 0;
}

export type MySchool = { id: string; name: string; approval_status: string; rejection_reason: string | null };

export async function findForAdmin(userId: string): Promise<MySchool | null> {
  const result = await pool.query<MySchool>(
    `SELECT s.id, s.name, s.approval_status, s.rejection_reason
     FROM schools s
     JOIN school_admins sa ON sa.school_id = s.id
     WHERE sa.user_id = $1`,
    [userId],
  );
  return result.rows[0] ?? null;
}