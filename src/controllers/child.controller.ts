import type { Request, Response } from 'express';
import { createChildSchema } from '../validators/profile.validators.js';
import * as childService from '../services/child.service.js';
import { requireUser } from '../utils/requireUser.js';

export async function createChild(req: Request, res: Response) {
  const user = requireUser(req);
  const input = createChildSchema.parse(req.body);
  const child = await childService.createChild(user.id, input);
  res.status(201).json({ status: 'success', data: { child } });
}

export async function listChildren(req: Request, res: Response) {
  const user = requireUser(req);
  const children = await childService.listChildren(user.id);
  res.json({ status: 'success', data: { children } });
}