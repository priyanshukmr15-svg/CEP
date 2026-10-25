import type { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import path from 'path';
import crypto from 'crypto';
import { AppError } from '../utils/AppError.js';
import { PROOF_DIR, PROOF_MIME_TYPES } from '../utils/issueFiles.js';

const storage = multer.diskStorage({
  destination: PROOF_DIR,
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${crypto.randomBytes(16).toString('hex')}${ext}`);
  },
});

// Up to 3 files in the form field "proof". Per-type size limits are checked in the service.
const rawUpload = multer({
  storage,
  limits: { fileSize: 30 * 1024 * 1024, files: 3 },
  fileFilter: (_req, file, cb) => {
    if (PROOF_MIME_TYPES.has(file.mimetype)) return cb(null, true);
    return cb(new AppError(400, 'Proof must be a JPEG/PNG/WEBP photo, a PDF, or an MP4/WEBM video'));
  },
}).array('proof', 3);

// Turns multer's own errors into friendly 400 messages.
export function uploadIssueProof(req: Request, res: Response, next: NextFunction) {
  rawUpload(req, res, (err: unknown) => {
    if (err instanceof multer.MulterError) {
      const message =
        err.code === 'LIMIT_FILE_SIZE'
          ? 'A file is too large (photos 5 MB, PDFs 10 MB, videos 30 MB)'
          : err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE'
            ? 'You can attach up to 3 files'
            : 'Invalid file upload';
      next(new AppError(400, message));
      return;
    }
    next(err);
  });
}
