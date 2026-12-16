import type { Request, Response } from 'express';
import {
  createCustomFacilitySchema,
  facilityIdSchema,
  saveFacilitySchema,
  updateCustomFacilitySchema,
} from '../validators/facility.validators.js';
import { env } from '../config/env.js';
import * as facilityService from '../services/facility.service.js';
import { requireUser } from '../utils/requireUser.js';
import { removeFiles } from '../utils/facilityFiles.js';
import type { UploadedFile } from '../utils/facilityFiles.js';

export async function saveFacility(req: Request, res: Response) {
  const user = requireUser(req);
  const input = saveFacilitySchema.parse(req.body);
  const facility = await facilityService.saveFacility(user.id, input);
  res.json({ status: 'success', data: { facility } });
}

export async function listFacilities(req: Request, res: Response) {
  const user = requireUser(req);
  const facilities = await facilityService.listFacilities(user.id);
  res.json({ status: 'success', data: { facilities } });
}

export async function createCustomFacility(req: Request, res: Response) {
  const user = requireUser(req);
  const input = createCustomFacilitySchema.parse(req.body);
  const facility = await facilityService.createCustomFacility(user.id, input);
  res.status(201).json({ status: 'success', data: { facility } });
}

export async function updateCustomFacility(req: Request, res: Response) {
  const user = requireUser(req);
  const facilityId = facilityIdSchema.parse(req.params.facilityId);
  const input = updateCustomFacilitySchema.parse(req.body);
  const facility = await facilityService.updateCustomFacility(user.id, facilityId, input);
  res.json({ status: 'success', data: { facility } });
}

export async function deleteCustomFacility(req: Request, res: Response) {
  const user = requireUser(req);
  const facilityId = facilityIdSchema.parse(req.params.facilityId);
  await facilityService.deleteCustomFacility(user.id, facilityId);
  res.json({ status: 'success', data: { deleted: true } });
}

export async function uploadEvidenceFiles(req: Request, res: Response) {
  const user = requireUser(req);
  const files = (req.files ?? []) as unknown as UploadedFile[];
  try {
    const claimId = facilityIdSchema.parse(req.params.claimId);
    const evidenceFiles = await facilityService.uploadEvidenceFiles(user.id, claimId, files);
    res.status(201).json({ status: 'success', data: { evidenceFiles } });
  } catch (error) {
    await removeFiles(files.map((f) => f.path));
    throw error;
  }
}

export async function deleteEvidenceFile(req: Request, res: Response) {
  const user = requireUser(req);
  const fileId = facilityIdSchema.parse(req.params.fileId);
  await facilityService.deleteEvidenceFile(user.id, fileId);
  res.json({ status: 'success', data: { deleted: true } });
}

export async function downloadEvidenceFile(req: Request, res: Response) {
  const fileId = facilityIdSchema.parse(req.params.fileId);
  const file = await facilityService.downloadEvidenceFile(fileId, req.user);

  const safeName = file.name.replace(/["\\\r\n]/g, '_');
  const allowedOrigins = env.CORS_ORIGIN.split(',').map((o) => o.trim()).filter(Boolean);

  res.setHeader('Content-Type', file.mimeType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader(
    'Content-Disposition',
    `inline; filename="${safeName}"; filename*=UTF-8''${encodeURIComponent(file.name)}`,
  );
  res.setHeader('Cache-Control', 'private, max-age=300');
  res.removeHeader('X-Frame-Options');
  res.setHeader('Content-Security-Policy', `frame-ancestors 'self' ${allowedOrigins.join(' ')}`);
  res.sendFile(file.absolutePath, (err) => {
    if (err && !res.headersSent) {
      res.status(404).json({ status: 'error', message: 'File not found' });
    }
  });
}
