import type { Request, Response } from 'express';
import { loginSchema, registerStudentSchema } from '../validators/auth.validators.js';
import * as authService from "../services/auth.service.js"
import { AppError } from '../utils/AppError.js';

export async function registerStudent(req: Request, res: Response) {
  const input = registerStudentSchema.parse(req.body);
  const result = await authService.registerStudent(input);
  res.status(201).json({ status: 'success', data: result });
}

export async function login(req: Request, res: Response) {
  const input = loginSchema.parse(req.body);
  const result = await authService.login(input);
  res.json({ status: 'success', data: result });
}

export async function me(req: Request, res: Response) {
  if (!req.user) throw new AppError(401, 'Login required');
  const user = await authService.getCurrentUser(req.user.id);
  res.json({ status: 'success', data: { user } });
}
