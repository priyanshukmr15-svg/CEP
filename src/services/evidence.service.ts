import * as evidenceRepository from '../repositories/evidence.repository.js';
import { AppError } from '../utils/AppError.js';
import type { AddEvidenceInput } from '../validators/extras.validators.js';
import { getSchoolIdForAdmin } from './scope.service.js';

export async function addEvidence(adminId: string, input: AddEvidenceInput) {
  const schoolId = await getSchoolIdForAdmin(adminId);
  const id = await evidenceRepository.addEvidence({
    schoolId,
    category: input.category,
    uploadedBy: adminId,
    fileType: input.fileType,
    url: input.url,
    name: input.name ?? null,
  });
  if (!id) throw new AppError(400, 'Claim this facility first, then attach evidence to it');
  return { id };
}

export async function listEvidence(adminId: string) {
  const schoolId = await getSchoolIdForAdmin(adminId);
  const rows = await evidenceRepository.listEvidence(schoolId);
  return rows.map((e) => ({
    category: e.category,
    type: e.file_type,
    url: e.url,
    name: e.original_name,
  }));
}