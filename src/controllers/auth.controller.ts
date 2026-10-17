import type { Request, Response } from 'express';
import { loginSchema, registerSchema } from '../validators/auth.validators.js';
import * as authService from '../services/auth.services.js';
import { AppError } from '../utils/AppError.js';

export async function register(req: Request, res: Response) {
  const input = registerSchema.parse(req.body);
  const result = await authService.register(input);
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