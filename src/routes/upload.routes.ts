import { Router } from 'express';
import { authenticate } from '../middlewares/authenticate.js';
import { uploadSingle } from '../middlewares/upload.js';
import { uploadFile } from '../controllers/upload.controller.js';

const router = Router();

// POST /api/upload — multipart/form-data, field name "file"
// Returns { url, filename, originalName, mimeType, sizeBytes }
router.post('/', authenticate, uploadSingle, uploadFile);

export default router;

