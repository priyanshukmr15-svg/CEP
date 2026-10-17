import type { Request, Response } from 'express';
import { idParamSchema } from '../validators/profile.validators.js';
import {
  createSafetyReportSchema,
  safetyStatusQuerySchema,
  updateSafetyReportSchema,
} from '../validators/extras.validators.js';
import * as safetyService from '../services/safety.service.js';
import { requireUser } from '../utils/requireUser.js';

export async function createReport(req: Request, res: Response) {
  const user = requireUser(req);
  const input = createSafetyReportSchema.parse(req.body);
  const report = await safetyService.createReport(user, input);
  res.status(201).json({ status: 'success', data: { report } });
}

export async function myReports(req: Request, res: Response) {
  const user = requireUser(req);
  const reports = await safetyService.listMine(user.id);
  res.json({ status: 'success', data: { reports } });
}

export async function boardReports(req: Request, res: Response) {
  const user = requireUser(req);
  const { status } = safetyStatusQuerySchema.parse(req.query);
  const reports = await safetyService.listForBoard(user.id, status);
  res.json({ status: 'success', data: { reports } });
}

export async function updateReport(req: Request, res: Response) {
  const user = requireUser(req);
  const { id } = idParamSchema.parse(req.params);
  const { status } = updateSafetyReportSchema.parse(req.body);
  const result = await safetyService.updateStatus(user.id, id, status);
  res.json({ status: 'success', data: result });
}