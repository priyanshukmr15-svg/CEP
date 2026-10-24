import { pool } from '../config/db.js';

export type AuditLogRow = {
  id: string;
  action: string;
  entity_type: string | null;
  entity_id: string | null;
  details: Record<string, unknown> | null;
  ip_address: string | null;
  created_at: Date;
  actor_id: string | null;
  actor_name: string | null;
  actor_email: string | null;
  actor_role: string | null;
};

export type AuditFilters = {
  action?: string | null;
  boardId?: string | null;
  limit: number;
  offset: number;
};

export async function listAuditLogs(filters: AuditFilters): Promise<{ logs: AuditLogRow[]; total: number }> {
  // If boardId is provided (for board_admin), restrict to actions performed by admins of that board
  // or actions targeting entities associated with that board.
  const whereClauses: string[] = [];
  const params: unknown[] = [];

  if (filters.action) {
    params.push(filters.action);
    whereClauses.push(`a.action ILIKE '%' || $${params.length} || '%'`);
  }

  if (filters.boardId) {
    params.push(filters.boardId);
    whereClauses.push(`(
      EXISTS (SELECT 1 FROM board_admins ba WHERE ba.user_id = a.actor_id AND ba.board_id = $${params.length})
      OR (a.entity_type = 'school' AND EXISTS (SELECT 1 FROM schools s WHERE s.id = a.entity_id AND s.board_id = $${params.length}))
      OR (a.entity_type = 'safety_report' AND EXISTS (
        SELECT 1 FROM safety_reports sr JOIN schools s ON s.id = sr.school_id WHERE sr.id = a.entity_id AND s.board_id = $${params.length}
      ))
    )`);
  }

  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

  const countQuery = `
    SELECT COUNT(*)::text AS total
    FROM audit_logs a
    ${whereSql}
  `;
  const countResult = await pool.query<{ total: string }>(countQuery, params);
  const total = parseInt(countResult.rows[0]?.total ?? '0', 10);

  params.push(filters.limit);
  const limitIdx = params.length;
  params.push(filters.offset);
  const offsetIdx = params.length;

  const dataQuery = `
    SELECT a.id, a.action, a.entity_type, a.entity_id, a.details, a.ip_address, a.created_at,
           a.actor_id, u.full_name AS actor_name, u.email AS actor_email, u.role AS actor_role
    FROM audit_logs a
    LEFT JOIN users u ON u.id = a.actor_id
    ${whereSql}
    ORDER BY a.created_at DESC
    LIMIT $${limitIdx} OFFSET $${offsetIdx}
  `;

  const dataResult = await pool.query<AuditLogRow>(dataQuery, params);

  return {
    logs: dataResult.rows,
    total,
  };
}

