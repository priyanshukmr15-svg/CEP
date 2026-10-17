import type { Request, Response } from 'express';
import { idParamSchema } from '../validators/profile.validators.js';
import { createTermSchema } from '../validators/term.validators.js';
import * as termService from '../services/term.service.js';

export async function listTerms(req: Request, res: Response) {
  const terms = await termService.listTerms();
  res.json({ status: 'success', data: { terms } });
}

export async function createTerm(req: Request, res: Response) {
  const input = createTermSchema.parse(req.body);
  const term = await termService.createTerm(input);
  res.status(201).json({ status: 'success', data: { term } });
}

export async function activateTerm(req: Request, res: Response) {
  const { id } = idParamSchema.parse(req.params);
  const result = await termService.activateTerm(id);
  res.json({ status: 'success', data: result });
}