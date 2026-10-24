import type { Request, Response } from 'express';
import { createStudentProfileSchema } from '../validators/profile.validators.js';
import * as studentService from '../services/student.service.js';
import { requireUser } from '../utils/requireUser.js';
import { z } from 'zod';

export async function createProfile(req: Request, res: Response) {
  const user = requireUser(req);
  const input = createStudentProfileSchema.parse(req.body);
  const profile = await studentService.createProfile(user.id, input);
  res.status(201).json({ status: 'success', data: { profile } });
}

export async function getMyProfile(req: Request, res: Response) {
  const user = requireUser(req);
  const profile = await studentService.getMyProfile(user.id);
  res.json({ status: 'success', data: { profile } });
}

const fileUrlsSchema = z.object({
  photoUrl: z.string().url().nullable().optional(),
  idCardUrl: z.string().url().nullable().optional(),
});

export async function updateFileUrls(req: Request, res: Response) {
  const user = requireUser(req);
  const { photoUrl, idCardUrl } = fileUrlsSchema.parse(req.body);
  await studentService.updateFileUrls(user.id, photoUrl, idCardUrl);
  res.json({ status: 'success', data: { message: 'Files saved' } });
}