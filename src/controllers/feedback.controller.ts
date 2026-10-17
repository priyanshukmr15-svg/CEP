import type { Request, Response } from 'express';
import { submitFeedbackSchema } from '../validators/feedback.validators.js';
import * as feedbackService from '../services/feedback.service.js';
import { requireUser } from '../utils/requireUser.js';

export async function getCycle(req: Request, res: Response) {
  const cycle = await feedbackService.getActiveCycle();
  res.json({ status: 'success', data: { cycle } });
}

export async function getQuestions(req: Request, res: Response) {
  const user = requireUser(req);
  const questions = await feedbackService.getQuestions(user);
  res.json({ status: 'success', data: { questions } });
}

export async function submit(req: Request, res: Response) {
  const user = requireUser(req);
  const input = submitFeedbackSchema.parse(req.body);
  const result = await feedbackService.submit(user, input);
  res.status(201).json({ status: 'success', data: result });
}