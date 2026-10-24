import type { Request, Response } from 'express';
import { z } from 'zod';
import { idParamSchema } from '../validators/profile.validators.js';
import * as historyService from '../services/history.service.js';
import { requireUser } from '../utils/requireUser.js';

export async function listHistory(req: Request, res: Response) {
  const user = requireUser(req);
  const submissions = await historyService.listHistory(user.id);
  res.json({ status: 'success', data: { submissions } });
}

export async function getSubmission(req: Request, res: Response) {
  const user = requireUser(req);
  const { id } = idParamSchema.parse(req.params);
  const submission = await historyService.getSubmission(user.id, id);
  res.json({ status: 'success', data: { submission } });
}

const compareQuerySchema = z.object({
  childId: z.string().uuid().optional(),
});

export async function compareTerms(req: Request, res: Response) {
  const user = requireUser(req);
  const { childId } = compareQuerySchema.parse(req.query);
  const result = await historyService.compareTerms(user, childId);
  res.json({ status: 'success', data: result });
}
