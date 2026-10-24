import type { Request, Response } from 'express';
import { commentDecisionSchema, commentParamsSchema } from '../validators/extras.validators.js';
import * as moderationService from '../services/moderation.service.js';
import { requireUser } from '../utils/requireUser.js';

export async function pendingComments(req: Request, res: Response) {
  const user = requireUser(req);
  const comments = await moderationService.listPending(user.id);
  res.json({ status: 'success', data: { comments } });
}

export async function decideComment(req: Request, res: Response) {
  const user = requireUser(req);
  const { submissionId, questionId } = commentParamsSchema.parse(req.params);
  const { decision, reason } = commentDecisionSchema.parse(req.body);
  const result = await moderationService.decide(
    user.id,
    submissionId,
    questionId,
    decision,
    reason ?? null,
  );
  res.json({ status: 'success', data: result });
}

export async function approvedComments(req: Request, res: Response) {
  const user = requireUser(req);
  const comments = await moderationService.listApprovedForSchool(user.id);
  res.json({ status: 'success', data: { comments } });
}
