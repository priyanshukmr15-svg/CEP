import type { Request, Response } from 'express';
import { z } from 'zod';
import { requireUser } from '../utils/requireUser.js';
import * as auditService from '../services/audit.service.js';

const auditQuerySchema = z.object({
  action: z.string().trim().optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  offset: z.coerce.number().int().min(0).optional(),
});

export async function listAuditLogs(req: Request, res: Response) {
  const user = requireUser(req);
  const query = auditQuerySchema.parse(req.query);
  const result = await auditService.getAuditLogs(user, query);
  res.json({ status: 'success', data: result });
}

