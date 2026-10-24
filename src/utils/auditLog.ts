import { pool } from '../config/db.js';

type AuditEntry = {
  actorId: string | null;
  action: string;
  entityType?: string;
  entityId?: string;
  details?: Record<string, unknown>;
  ipAddress?: string;
};

/**
 * Writes one row to audit_logs. Fire-and-forget: never throws so it never
 * blocks or fails the caller's response.
 */
export function auditLog(entry: AuditEntry): void {
  pool
    .query(
      `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, details, ip_address)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        entry.actorId ?? null,
        entry.action,
        entry.entityType ?? null,
        entry.entityId ?? null,
        entry.details ? JSON.stringify(entry.details) : null,
        entry.ipAddress ?? null,
      ],
    )
    .catch((err) => console.error('[audit] write failed:', err));
}
