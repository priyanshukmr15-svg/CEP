import type { Request, Response } from 'express';
import { saveFacilitySchema } from '../validators/facility.validators.js';
import * as facilityService from '../services/facility.service.js';
import { requireUser } from '../utils/requireUser.js';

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