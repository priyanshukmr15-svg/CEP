import type { Request, Response } from 'express';
import { registerSchoolSchema, searchSchoolsSchema } from '../validators/school.validators.js';
import * as schoolService from '../services/school.service.js';

export async function listBoards(req: Request, res: Response) {
  const boards = await schoolService.listBoards();
  res.json({ status: 'success', data: { boards } });
}

export async function registerSchool(req: Request, res: Response) {
  const input = registerSchoolSchema.parse(req.body);
  const result = await schoolService.registerSchool(input);
  res.status(201).json({ status: 'success', data: result });
}

export async function searchSchools(req: Request, res: Response) {
  const input = searchSchoolsSchema.parse(req.query);
  const schools = await schoolService.searchSchools(input);
  res.json({ status: 'success', data: { schools } });
}