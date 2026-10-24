import multer from 'multer';
import path from 'path';
import crypto from 'crypto';
import { AppError } from '../utils/AppError.js';

const MAX = 5 * 1024 * 1024; // 5 MB

const storage = multer.diskStorage({
  destination: 'private-uploads/feedback/',
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${crypto.randomBytes(16).toString('hex')}${ext}`);
  },
});

export const uploadFeedbackPhoto = multer({
  storage,
  limits: { fileSize: MAX },
  fileFilter: (_req, file, cb) => {
    const allowed = new Set(['image/jpeg', 'image/png', 'image/webp']);
    if (allowed.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new AppError(400, 'Only JPEG, PNG and WEBP photos are allowed') as unknown as null, false);
    }
  },
}).single('photo');
