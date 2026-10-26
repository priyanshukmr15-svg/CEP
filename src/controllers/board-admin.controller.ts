import type { Request, Response } from 'express';
import * as scoreDropService from '../services/score-drop.service.js';
import { requireUser } from '../utils/requireUser.js';

export async function scoreDrops(req: Request, res: Response) {
  const user = requireUser(req);
  const drops = await scoreDropService.getScoreDrops(user.id);
  res.json({ status: 'success', data: { drops } });
}

