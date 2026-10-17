import type { UserRole } from '../repositories/user.repository.js';

declare global {
  namespace Express {
    interface Request {
      user?: { id: string; role: UserRole };
    }
  }
}

export {};