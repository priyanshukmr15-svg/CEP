import type { Request, Response } from 'express';
import {
  createCustomFacilitySchema,
  facilityIdSchema,
  saveFacilitySchema,
  updateCustomFacilitySchema,
} from '../validators/facility.validators.js';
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