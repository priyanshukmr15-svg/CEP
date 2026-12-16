import fsSync from 'fs';
import { hasValidSignature, removeFiles } from './issueFiles.js';
import type { UploadedFile } from './issueFiles.js';

// Facility proof files live here. This folder is NOT served publicly:
// files are only readable through GET /api/facilities/evidence-files/:fileId/download
export const FACILITY_DIR = 'private-uploads/facility';

// Ensure destination directory exists when module loads.
fsSync.mkdirSync(FACILITY_DIR, { recursive: true });

export const FACILITY_MAX_SIZE = 5 * 1024 * 1024; // 5 MB
export const FACILITY_MAX_FILES = 3;

export const FACILITY_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
]);

export const FACILITY_EXT_BY_MIME: Record<string, string> = {
  'application/pdf': '.pdf',
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

export { hasValidSignature, removeFiles };
export type { UploadedFile };
