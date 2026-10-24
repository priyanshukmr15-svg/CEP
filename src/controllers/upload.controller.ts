import type { Request, Response } from 'express';
import path from 'path';
import { requireUser } from '../utils/requireUser.js';
import { AppError } from '../utils/AppError.js';
import { env } from '../config/env.js';

export async function uploadFile(req: Request, res: Response) {
  requireUser(req); // ensures authenticated — throws 401 if not

  if (!req.file) throw new AppError(400, 'No file provided. Use field name "file".');

  const filename = path.basename(req.file.filename);
  // Build a publicly accessible URL.
  // In production replace this with a real CDN/S3 pre-signed URL or object URL.
  const fileUrl = `${env.PUBLIC_BASE_URL}/uploads/${filename}`;

  res.status(201).json({
    status: 'success',
    data: {
      url: fileUrl,
      filename,
      originalName: req.file.originalname,
      mimeType: req.file.mimetype,
      sizeBytes: req.file.size,
    },
  });
}

