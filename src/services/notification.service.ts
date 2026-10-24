import * as notificationRepo from '../repositories/notification.repository.js';
import type { NotificationRow } from '../repositories/notification.repository.js';

function toNotificationItem(row: NotificationRow) {
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    message: row.message,
    linkUrl: row.link_url,
    isRead: row.is_read,
    createdAt: row.created_at,
  };
}

export async function getUserNotifications(userId: string) {
  const [rows, unreadCount] = await Promise.all([
    notificationRepo.listByUser(userId),
    notificationRepo.countUnreadByUser(userId),
  ]);

  return {
    notifications: rows.map(toNotificationItem),
    unreadCount,
  };
}

export async function markNotificationAsRead(userId: string, notificationId: string) {
  return notificationRepo.markRead(userId, notificationId);
}

export async function markAllNotificationsAsRead(userId: string) {
  const updatedCount = await notificationRepo.markAllRead(userId);
  return { updatedCount };
}

/**
 * Sends a notification safely. Logs on failure but never throws to avoid
 * interrupting the primary transaction.
 */
export async function sendNotification(data: {
  userId: string;
  type: string;
  title: string;
  message: string;
  linkUrl?: string;
}): Promise<void> {
  try {
    await notificationRepo.createNotification(data);
  } catch (error) {
    console.error('[notification] Failed to send notification:', error);
  }
}

