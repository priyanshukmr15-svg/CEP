import { pool } from '../config/db.js';

export type SafetyRow = {
  id: string;
  school_name: string;
  category: string;
  description: string;
  status: string;
  created_at: Date;
  overdue: boolean;
};

type NewReport = { reporterId: string; schoolId: string; category: string; description: string };

export async function createReport(input: NewReport): Promise<{ id: string; status: string }> {
  const result = await pool.query<{ id: string; status: string }>(
    `INSERT INTO safety_reports (reporter_id, school_id, category, description)
     VALUES ($1, $2, $3, $4)
     RETURNING id, status`,
    [input.reporterId, input.schoolId, input.category, input.description],
  );
  const row = result.rows[0];
  if (!row) throw new Error('Insert returned no row');
  return row;
}

// "overdue" = still unresolved after 72 hours (a success metric from the README).
const OVERDUE = `(r.status IN ('open', 'in_review') AND r.created_at < now() - interval '72 hours')`;

export async function listMine(userId: string): Promise<SafetyRow[]> {
  const result = await pool.query<SafetyRow>(
    `SELECT r.id, s.name AS school_name, r.category, r.description, r.status, r.created_at,
            ${OVERDUE} AS overdue
     FROM safety_reports r
     JOIN schools s ON s.id = r.school_id
     WHERE r.reporter_id = $1
     ORDER BY r.created_at DESC`,
    [userId],
  );
  return result.rows;
}

// Note: the reporter's identity is deliberately NOT selected for the board admin.
export async function listForBoard(boardId: string, status: string): Promise<SafetyRow[]> {
  const result = await pool.query<SafetyRow>(
    `SELECT r.id, s.name AS school_name, r.category, r.description, r.status, r.created_at,
            ${OVERDUE} AS overdue
     FROM safety_reports r
     JOIN schools s ON s.id = r.school_id
     WHERE s.board_id = $1 AND r.status = $2
     ORDER BY r.created_at
     LIMIT 100`,
    [boardId, status],
  );
  return result.rows;
}

type StatusUpdate = { id: string; boardId: string; status: string; reviewerId: string };

export async function updateStatus(input: StatusUpdate): Promise<boolean> {
  const result = await pool.query(
    `UPDATE safety_reports r
     SET status = $3::text,
         resolved_by = CASE WHEN $3::text IN ('resolved', 'dismissed') THEN $4::uuid ELSE NULL END,
         resolved_at = CASE WHEN $3::text IN ('resolved', 'dismissed') THEN now() ELSE NULL END
     FROM schools s
     WHERE r.id = $1::uuid
       AND s.id = r.school_id
       AND s.board_id = $2::uuid`,
    [input.id, input.boardId, input.status, input.reviewerId],
  );
  return (result.rowCount ?? 0) > 0;
}