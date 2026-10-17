import type { Request, Response } from 'express';
import { idParamSchema } from '../validators/profile.validators.js';
import * as profileService from '../services/profile.service.js';

export async function getProfile(req: Request, res: Response) {
  const { id } = idParamSchema.parse(req.params);
  const profile = await profileService.getPublicProfile(id);
  res.json({ status: 'success', data: { profile } });
}