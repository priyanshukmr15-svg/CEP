import type { Request, Response } from 'express';
import { idParamSchema } from '../validators/profile.validators.js';
import {
  createSafetyReportSchema,
  safetyStatusQuerySchema,
  updateSafetyReportSchema,
} from '../validators/extras.validators.js';
import {
  acknowledgeIssueSchema,
  attachmentParamsSchema,
  confirmFixSchema,
  issueStatusQuerySchema,
  resolveIssueSchema,
} from '../validators/issue.validators.js';
import * as safetyService from '../services/safety.service.js';
import { requireUser } from '../utils/requireUser.js';
import { removeFiles } from '../utils/issueFiles.js';
import type { UploadedFile } from '../utils/issueFiles.js';

// ---- student / parent ------------------------------------------------------

export async function createReport(req: Request, res: Response) {
  const user = requireUser(req);
  const input = createSafetyReportSchema.parse(req.body);
  const report = await safetyService.createReport(user, input);
  res.status(201).json({ status: 'success', data: { report } });
}

export async function myReports(req: Request, res: Response) {
  const user = requireUser(req);
  const reports = await safetyService.listMine(user.id);
  res.json({ status: 'success', data: { reports } });
}

export async function myReportDetail(req: Request, res: Response) {
  const user = requireUser(req);
  const { id } = idParamSchema.parse(req.params);
  const report = await safetyService.myDetail(user.id, id);
  res.json({ status: 'success', data: { report } });
}

export async function confirmFix(req: Request, res: Response) {
  const user = requireUser(req);
  const { id } = idParamSchema.parse(req.params);
  const { fixed, note, shareDetails } = confirmFixSchema.parse(req.body);
  const result = await safetyService.confirmFix(user, id, fixed, note ?? null, shareDetails);
  res.json({ status: 'success', data: result });
}

// ---- school admin ----------------------------------------------------------

export async function schoolReports(req: Request, res: Response) {
  const user = requireUser(req);
  const { status } = issueStatusQuerySchema.parse(req.query);
  const reports = await safetyService.listForSchool(user.id, status);
  res.json({ status: 'success', data: { reports } });
}

export async function schoolReportDetail(req: Request, res: Response) {
  const user = requireUser(req);
  const { id } = idParamSchema.parse(req.params);
  const report = await safetyService.schoolDetail(user.id, id);
  res.json({ status: 'success', data: { report } });
}

export async function acknowledge(req: Request, res: Response) {
  const user = requireUser(req);
  const { id } = idParamSchema.parse(req.params);
  const { note } = acknowledgeIssueSchema.parse(req.body ?? {});
  const result = await safetyService.acknowledge(user.id, id, note ?? null);
  res.json({ status: 'success', data: result });
}

export async function resolveWithProof(req: Request, res: Response) {
  const user = requireUser(req);
  // multer already saved the files; if anything below fails we delete them again.
  const files = (req.files ?? []) as unknown as UploadedFile[];
  try {
    const { id } = idParamSchema.parse(req.params);
    const { note } = resolveIssueSchema.parse(req.body);
    const result = await safetyService.resolveWithProof(user.id, id, note, files);
    res.json({ status: 'success', data: result });
  } catch (error) {
    await removeFiles(files.map((f) => f.path));
    throw error;
  }
}

// ---- proof files (student, parent, school admin, board admin) --------------

export async function downloadAttachment(req: Request, res: Response) {
  const user = requireUser(req);
  const { attachmentId } = attachmentParamsSchema.parse(req.params);
  const file = await safetyService.openAttachment(user, attachmentId);

  res.setHeader('Content-Type', file.mimeType);
  res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(file.name)}`);
  res.setHeader('Cache-Control', 'private, max-age=300');
  res.sendFile(file.absolutePath, (err) => {
    if (err && !res.headersSent) {
      res.status(404).json({ status: 'error', message: 'File not found' });
    }
  });
}

// ---- board admin -----------------------------------------------------------

export async function boardReports(req: Request, res: Response) {
  const user = requireUser(req);
  const { status } = safetyStatusQuerySchema.parse(req.query);
  const reports = await safetyService.listForBoard(user.id, status);
  res.json({ status: 'success', data: { reports } });
}

export async function boardReportDetail(req: Request, res: Response) {
  const user = requireUser(req);
  const { id } = idParamSchema.parse(req.params);
  const report = await safetyService.boardDetail(user.id, id);
  res.json({ status: 'success', data: { report } });
}

export async function revealReporter(req: Request, res: Response) {
  const user = requireUser(req);
  const { id } = idParamSchema.parse(req.params);
  const reporter = await safetyService.revealReporter(user.id, id);
  res.json({ status: 'success', data: { reporter, ...reporter } });
}

export async function updateReport(req: Request, res: Response) {
  const user = requireUser(req);
  const { id } = idParamSchema.parse(req.params);
  const { status } = updateSafetyReportSchema.parse(req.body);
  const result = await safetyService.updateStatus(user.id, id, status);
  res.json({ status: 'success', data: result });
}
