import fs from 'fs/promises';

// Proof files live here. This folder is NOT served publicly:
// files are only readable through GET /api/safety-reports/attachments/:id
export const PROOF_DIR = 'private-uploads/issues';

// The parts of a multer file that we use.
export type UploadedFile = {
  path: string;
  filename: string;
  originalname: string;
  mimetype: string;
  size: number;
};

export const PROOF_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
  'video/mp4',
  'video/webm',
]);

// Different limits per kind of file.
export function maxSizeFor(mimetype: string): number {
  if (mimetype.startsWith('image/')) return 5 * 1024 * 1024; // 5 MB
  if (mimetype === 'application/pdf') return 10 * 1024 * 1024; // 10 MB
  return 30 * 1024 * 1024; // video: 30 MB
}

// The browser tells us a file's type, but it can lie. Check the first bytes too.
export async function hasValidSignature(filePath: string, mimetype: string): Promise<boolean> {
  const handle = await fs.open(filePath, 'r');
  try {
    const buf = Buffer.alloc(12);
    await handle.read(buf, 0, 12, 0);
    const text = (from: number, to: number) => buf.subarray(from, to).toString('latin1');

    switch (mimetype) {
      case 'image/jpeg':
        return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
      case 'image/png':
        return buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
      case 'image/webp':
        return text(0, 4) === 'RIFF' && text(8, 12) === 'WEBP';
      case 'application/pdf':
        return text(0, 4) === '%PDF';
      case 'video/mp4':
        return text(4, 8) === 'ftyp';
      case 'video/webm':
        return buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3;
      default:
        return false;
    }
  } finally {
    await handle.close();
  }
}

export async function removeFiles(paths: string[]): Promise<void> {
  await Promise.all(paths.map((p) => fs.unlink(p).catch(() => undefined)));
}
