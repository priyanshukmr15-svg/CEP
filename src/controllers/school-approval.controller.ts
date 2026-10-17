import type { Request, Response } from 'express';
import {
  idParamSchema,
  reviewDecisionSchema,
  reviewListQuerySchema,
} from '../validators/profile.validators.js';
import * as approvalService from '../services/school-approval.service.js';
import { requireUser } from '../utils/requireUser.js';

export async function list(req: Request, res: Response) {
  const user = requireUser(req);
  const { status } = reviewListQuerySchema.parse(req.query);
  const schools = await approvalService.listForBoard(user.id, status);
  res.json({ status: 'success', data: { schools } });
}

export async function decide(req: Request, res: Response) {
  const user = requireUser(req);
  const { id } = idParamSchema.parse(req.params);
  const input = reviewDecisionSchema.parse(req.body);
  const result = await approvalService.decide(user.id, id, input);
  res.json({ status: 'success', data: result });
}

export async function mine(req: Request, res: Response) {
  const user = requireUser(req);
  const school = await approvalService.getMine(user.id);
  res.json({ status: 'success', data: { school } });
}