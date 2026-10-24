import { pool } from '../config/db.js';

export type NotificationRow = {
  id: string;
  user_id: string;
  type: string;
  title: string;
  message: string;
  link_url: string | null;
  is_read: boolean;
  created_at: Date;
};

export async function createNotification(data: {
  userId: string;
  type: string;
  title: string;
  message: string;
  linkUrl?: string | null;
}): Promise<NotificationRow> {
  const result = await pool.query<NotificationRow>(
    `INSERT INTO notifications (user_id, type, title, message, link_url)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING *`,
    [data.userId, data.type, data.title, data.message, data.linkUrl ?? null],
  );
  return result.rows[0]!;
}

export async function listByUser(userId: string, limit = 40): Promise<NotificationRow[]> {
  const result = await pool.query<NotificationRow>(
    `SELECT id, user_id, type, title, message, link_url, is_read, created_at
     FROM notifications
     WHERE user_id = $1
     ORDER BY created_at DESC
     LIMIT $2`,
    [userId, limit],
  );
  return result.rows;
}

export async function countUnreadByUser(userId: string): Promise<number> {
  const result = await pool.query<{ count: string }>(
    `SELECT COUNT(*)::text AS count
     FROM notifications
     WHERE user_id = $1 AND is_read = false`,
    [userId],
  );
  return parseInt(result.rows[0]?.count ?? '0', 10);
}

export async function markRead(userId: string, notificationId: string): Promise<boolean> {
  const result = await pool.query(
    `UPDATE notifications
     SET is_read = true
     WHERE id = $1 AND user_id = $2`,
    [notificationId, userId],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function markAllRead(userId: string): Promise<number> {
  const result = await pool.query(
    `UPDATE notifications
     SET is_read = true
     WHERE user_id = $1 AND is_read = false`,
    [userId],
  );
  return result.rowCount ?? 0;
}

