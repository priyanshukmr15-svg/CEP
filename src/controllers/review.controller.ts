import type { Request, Response } from 'express';
import {
  idParamSchema,
  reviewDecisionSchema,
  reviewListQuerySchema,
} from '../validators/profile.validators.js';
import * as reviewService from '../services/review.service.js';
import { requireUser } from '../utils/requireUser.js';

export async function listStudents(req: Request, res: Response) {
  const user = requireUser(req);
  const { status } = reviewListQuerySchema.parse(req.query);
  const students = await reviewService.listStudents(user, status);
  res.json({ status: 'success', data: { students } });
}

export async function listChildren(req: Request, res: Response) {
  const user = requireUser(req);
  const { status } = reviewListQuerySchema.parse(req.query);
  const children = await reviewService.listChildren(user, status);
  res.json({ status: 'success', data: { children } });
}

export async function reviewStudent(req: Request, res: Response) {
  const user = requireUser(req);
  const { id } = idParamSchema.parse(req.params);
  const input = reviewDecisionSchema.parse(req.body);
  const result = await reviewService.decide('student', user, id, input);
  res.json({ status: 'success', data: result });
}

export async function reviewChild(req: Request, res: Response) {
  const user = requireUser(req);
  const { id } = idParamSchema.parse(req.params);
  const input = reviewDecisionSchema.parse(req.body);
  const result = await reviewService.decide('child', user, id, input);
  res.json({ status: 'success', data: result });
}