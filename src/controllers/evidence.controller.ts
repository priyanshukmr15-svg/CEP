import type { Request, Response } from 'express';
import { addEvidenceSchema } from '../validators/extras.validators.js';
import * as evidenceService from '../services/evidence.service.js';
import { requireUser } from '../utils/requireUser.js';

export async function addEvidence(req: Request, res: Response) {
  const user = requireUser(req);
  const input = addEvidenceSchema.parse(req.body);
  const evidence = await evidenceService.addEvidence(user.id, input);
  res.status(201).json({ status: 'success', data: { evidence } });
}

export async function listEvidence(req: Request, res: Response) {
  const user = requireUser(req);
  const evidence = await evidenceService.listEvidence(user.id);
  res.json({ status: 'success', data: { evidence } });
}