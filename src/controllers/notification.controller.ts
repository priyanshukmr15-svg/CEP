import type { Request, Response } from 'express';
import { requireUser } from '../utils/requireUser.js';
import { idParamSchema } from '../validators/profile.validators.js';
import * as notificationService from '../services/notification.service.js';

export async function listNotifications(req: Request, res: Response) {
  const user = requireUser(req);
  const result = await notificationService.getUserNotifications(user.id);
  res.json({ status: 'success', data: result });
}

export async function markAsRead(req: Request, res: Response) {
  const user = requireUser(req);
  const { id } = idParamSchema.parse(req.params);
  await notificationService.markNotificationAsRead(user.id, id);
  res.json({ status: 'success', data: { message: 'Notification marked as read' } });
}

export async function markAllAsRead(req: Request, res: Response) {
  const user = requireUser(req);
  const result = await notificationService.markAllNotificationsAsRead(user.id);
  res.json({ status: 'success', data: result });
}

