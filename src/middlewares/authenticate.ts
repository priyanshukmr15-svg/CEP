import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';
import type { UserRole } from '../repositories/user.repository.js';

type TokenPayload = { sub: string; role: UserRole };

export function authenticate(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    throw new AppError(401, 'Login required');
  }

  let payload: TokenPayload;
  try {
    payload = jwt.verify(header.slice('Bearer '.length), env.JWT_ACCESS_SECRET) as TokenPayload;
  } catch {
    throw new AppError(401, 'Invalid or expired token');
  }

  req.user = { id: payload.sub, role: payload.role };
  next();
}

export function optionalAuthenticate(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    next();
    return;
  }

  try {
    const payload = jwt.verify(header.slice('Bearer '.length), env.JWT_ACCESS_SECRET) as TokenPayload;
    req.user = { id: payload.sub, role: payload.role };
  } catch {
    // Ignore invalid/expired token on public-capable endpoints; service will enforce access.
  }
  next();
}