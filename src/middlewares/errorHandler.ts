import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import multer from 'multer';
import { AppError } from '../utils/AppError.js';

export function errorHandler(err: unknown, req: Request, res: Response, next: NextFunction) {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({ status: 'error', message: err.message });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({ status: 'error', message: 'Invalid input', issues: err.issues });
    return;
  }

  if (err instanceof multer.MulterError) {
    const msg = err.code === 'LIMIT_FILE_SIZE'
      ? 'Photo must be 5 MB or smaller'
      : `Upload error: ${err.message}`;
    res.status(400).json({ status: 'error', message: msg });
    return;
  }

  console.error(err);
  res.status(500).json({ status: 'error', message: 'Something went wrong' });
}