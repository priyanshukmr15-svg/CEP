import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../utils/AppError.js';
import type { UserRole } from '../repositories/user.repository.js';

export function authorize(...allowedRoles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) throw new AppError(401, 'Login required');
    if (!allowedRoles.includes(req.user.role)) {
      throw new AppError(403, 'You do not have permission to do this');
    }
    next();
  };
}