import type { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import crypto from 'crypto';
import { AppError } from '../utils/AppError.js';
import {
  FACILITY_DIR,
  FACILITY_EXT_BY_MIME,
  FACILITY_MAX_FILES,
  FACILITY_MAX_SIZE,
  FACILITY_MIME_TYPES,
} from '../utils/facilityFiles.js';

const storage = multer.diskStorage({
  destination: FACILITY_DIR,
  filename: (_req, file, cb) => {
    const ext = FACILITY_EXT_BY_MIME[file.mimetype] ?? '';
    cb(null, `${crypto.randomBytes(16).toString('hex')}${ext}`);
  },
});

// Up to 3 files in the form field "files". Max 5 MB per file.
const rawUpload = multer({
  storage,
  limits: { fileSize: FACILITY_MAX_SIZE, files: FACILITY_MAX_FILES },
  fileFilter: (_req, file, cb) => {
    if (FACILITY_MIME_TYPES.has(file.mimetype)) return cb(null, true);
    return cb(new AppError(400, 'Proof must be a PDF, JPG, PNG, or WEBP file'));
  },
}).array('files', FACILITY_MAX_FILES);

// Turns multer's own errors into friendly 400 messages.
export function uploadFacilityEvidence(req: Request, res: Response, next: NextFunction) {
  rawUpload(req, res, (err: unknown) => {
    if (err instanceof multer.MulterError) {
      const message =
        err.code === 'LIMIT_FILE_SIZE'
          ? 'Each proof file must be 5 MB or smaller'
          : err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE'
            ? 'You can attach up to 3 proof files per claim'
            : 'Invalid file upload';
      next(new AppError(400, message));
      return;
    }
    next(err);
  });
}
