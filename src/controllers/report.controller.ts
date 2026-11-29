import type { Request, Response } from 'express';
import { idParamSchema } from '../validators/profile.validators.js';
import { rankingQuerySchema } from '../validators/report.validators.js';
import * as reportService from '../services/report.service.js';
import { requireUser } from '../utils/requireUser.js';

export async function schoolReport(req: Request, res: Response) {
  const user = requireUser(req);
  const report = await reportService.getSchoolReport(user.id);
  res.json({ status: 'success', data: { report } });
}

export async function boardOverview(req: Request, res: Response) {
  const user = requireUser(req);
  const overview = await reportService.getBoardOverview(user.id);
  res.json({ status: 'success', data: overview });
}

export async function boardSchoolReport(req: Request, res: Response) {
  const user = requireUser(req);
  const { id } = idParamSchema.parse(req.params);
  const report = await reportService.getBoardSchoolReport(user.id, id);
  res.json({ status: 'success', data: { report } });
}

export async function rankings(req: Request, res: Response) {
  const filters = rankingQuerySchema.parse(req.query);
  const result = await reportService.getRankings({
    city: filters.city || null,
    boardId: filters.boardId ?? null,
    board: filters.board ?? null,
    sort: filters.sort,
  });
  res.json({ status: 'success', data: result });
}