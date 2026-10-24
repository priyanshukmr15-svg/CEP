import * as auditRepo from '../repositories/audit.repository.js';
import type { AuditLogRow } from '../repositories/audit.repository.js';
import type { UserRole } from '../repositories/user.repository.js';
import { getBoardIdForAdmin } from './scope.service.js';

type UserContext = { id: string; role: UserRole };

type QueryOptions = {
  action?: string | undefined;
  limit?: number | undefined;
  offset?: number | undefined;
};

function formatAuditLog(row: AuditLogRow) {
  return {
    id: row.id,
    action: row.action,
    entityType: row.entity_type,
    entityId: row.entity_id,
    details: row.details,
    ipAddress: row.ip_address,
    createdAt: row.created_at,
    actor: row.actor_id
      ? {
          id: row.actor_id,
          fullName: row.actor_name,
          email: row.actor_email,
          role: row.actor_role,
        }
      : null,
  };
}

export async function getAuditLogs(user: UserContext, options: QueryOptions) {
  let boardId: string | null = null;
  if (user.role === 'board_admin') {
    boardId = await getBoardIdForAdmin(user.id);
  }

  const limit = Math.min(Math.max(options.limit ?? 25, 1), 100);
  const offset = Math.max(options.offset ?? 0, 0);

  const { logs, total } = await auditRepo.listAuditLogs({
    action: options.action ?? null,
    boardId,
    limit,
    offset,
  });

  return {
    logs: logs.map(formatAuditLog),
    total,
    limit,
    offset,
  };
}

