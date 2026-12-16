import path from 'path';
import * as facilityRepository from '../repositories/facility.repository.js';
import * as feedbackRepository from '../repositories/feedback.repository.js';
import type { FacilityEvidenceFileRow, FacilityRow } from '../repositories/facility.repository.js';
import type { UserRole } from '../repositories/user.repository.js';
import { AppError } from '../utils/AppError.js';
import { getConstraint, isUniqueViolation } from '../utils/dbErrors.js';
import {
  FACILITY_DIR,
  FACILITY_MAX_FILES,
  FACILITY_MAX_SIZE,
  hasValidSignature,
  removeFiles,
} from '../utils/facilityFiles.js';
import type { UploadedFile } from '../utils/facilityFiles.js';
import type {
  CreateCustomFacilityInput,
  SaveFacilityInput,
  UpdateCustomFacilityInput,
} from '../validators/facility.validators.js';

function toEvidenceFile(e: FacilityEvidenceFileRow) {
  return {
    id: e.id,
    name: e.original_name,
    mimeType: e.mime_type,
    sizeBytes: e.size_bytes,
  };
}

function toFacility(f: FacilityRow, files: FacilityEvidenceFileRow[] = []) {
  return {
    id: f.id,
    category: f.category,
    name: f.custom_name ?? f.category,
    isCustom: f.custom_name !== null,
    status: f.status,
    description: f.description,
    isPublic: f.is_public,
    claimedOn: f.claimed_on,
    evidenceFiles: files.map(toEvidenceFile),
  };
}

function throwDuplicateName(error: unknown): never {
  if (
    isUniqueViolation(error) &&
    getConstraint(error) === 'school_facilities_school_name_key'
  ) {
    throw new AppError(409, 'A facility with that name already exists for this school');
  }
  throw error;
}

async function getSchoolId(adminId: string): Promise<string> {
  const schoolId = await facilityRepository.findSchoolIdForAdmin(adminId);
  if (!schoolId) throw new AppError(403, 'Your account is not linked to a school');
  return schoolId;
}

export async function saveFacility(adminId: string, input: SaveFacilityInput) {
  const schoolId = await getSchoolId(adminId);
  const existing = await facilityRepository.findBySchoolAndCategory(schoolId, input.category);

  if (input.status === 'available') {
    const fileCount = existing ? await facilityRepository.countEvidenceFiles(existing.id) : 0;
    if (fileCount === 0) {
      throw new AppError(400, 'Attach at least one proof file (PDF or image) for this facility.');
    }
  }

  const facility = await facilityRepository.upsertFacility({
    schoolId,
    category: input.category,
    status: input.status,
    description: input.description ?? null,
    isPublic: input.isPublic,
  });
  const files = await facilityRepository.listEvidenceFilesForClaim(facility.id);
  return toFacility(facility, files);
}

export async function listFacilities(adminId: string) {
  const schoolId = await getSchoolId(adminId);
  const [facilities, allFiles] = await Promise.all([
    facilityRepository.listFacilities(schoolId),
    facilityRepository.listEvidenceFilesForSchool(schoolId),
  ]);

  const filesByClaim = new Map<string, FacilityEvidenceFileRow[]>();
  for (const file of allFiles) {
    const list = filesByClaim.get(file.claim_id);
    if (list) list.push(file);
    else filesByClaim.set(file.claim_id, [file]);
  }

  return facilities.map((f) => toFacility(f, filesByClaim.get(f.id) ?? []));
}

export async function createCustomFacility(adminId: string, input: CreateCustomFacilityInput) {
  const schoolId = await getSchoolId(adminId);
  if (input.status === 'available') {
    throw new AppError(400, 'Attach at least one proof file (PDF or image) for this facility.');
  }
  try {
    const created = await facilityRepository.createCustomFacility({
      schoolId,
      name: input.name,
      description: input.description ?? null,
      status: input.status,
      isPublic: input.isPublic,
    });
    return toFacility(created, []);
  } catch (error) {
    throwDuplicateName(error);
  }
}

export async function updateCustomFacility(
  adminId: string,
  facilityId: string,
  input: UpdateCustomFacilityInput,
) {
  const schoolId = await getSchoolId(adminId);
  if (input.status === 'available') {
    const count = await facilityRepository.countEvidenceFiles(facilityId);
    if (count === 0) {
      throw new AppError(400, 'Attach at least one proof file (PDF or image) for this facility.');
    }
  }
  try {
    const facility = await facilityRepository.updateCustomFacility({
      schoolId,
      facilityId,
      name: input.name,
      description: input.description,
      status: input.status,
      isPublic: input.isPublic,
    });
    if (!facility) throw new AppError(404, 'Custom facility not found');
    const files = await facilityRepository.listEvidenceFilesForClaim(facility.id);
    return toFacility(facility, files);
  } catch (error) {
    throwDuplicateName(error);
  }
}

export async function deleteCustomFacility(adminId: string, facilityId: string) {
  const schoolId = await getSchoolId(adminId);
  const files = await facilityRepository.listEvidenceFilesForClaim(facilityId);
  const deleted = await facilityRepository.deleteCustomFacility(schoolId, facilityId);
  if (!deleted) throw new AppError(404, 'Custom facility not found');
  await removeFiles(files.map((f) => path.resolve(FACILITY_DIR, path.basename(f.stored_name))));
}

export async function uploadEvidenceFiles(
  adminId: string,
  claimId: string,
  files: UploadedFile[],
) {
  if (files.length === 0) {
    throw new AppError(400, 'Attach at least one proof file (PDF or image) for this facility.');
  }

  const paths = files.map((f) => f.path);
  try {
    const schoolId = await getSchoolId(adminId);
    const claim = await facilityRepository.findClaimByIdAndSchool(claimId, schoolId);
    if (!claim) {
      throw new AppError(404, 'Facility claim not found');
    }

    const existingCount = await facilityRepository.countEvidenceFiles(claimId);
    if (existingCount + files.length > FACILITY_MAX_FILES) {
      throw new AppError(400, `You can attach up to ${FACILITY_MAX_FILES} proof files per claim`);
    }

    for (const file of files) {
      if (!(await hasValidSignature(file.path, file.mimetype))) {
        throw new AppError(400, `"${file.originalname}" is not a valid ${file.mimetype} file`);
      }
      if (file.size > FACILITY_MAX_SIZE) {
        throw new AppError(400, `"${file.originalname}" is larger than 5 MB`);
      }
    }

    const created = await facilityRepository.createEvidenceFiles({
      claimId,
      schoolId,
      uploadedBy: adminId,
      files: files.map((f) => ({
        originalName: f.originalname.slice(0, 200),
        storedName: f.filename,
        mimeType: f.mimetype,
        sizeBytes: f.size,
      })),
    });

    return created.map(toEvidenceFile);
  } catch (error) {
    await removeFiles(paths);
    throw error;
  }
}

export async function deleteEvidenceFile(adminId: string, fileId: string) {
  const schoolId = await getSchoolId(adminId);
  const deleted = await facilityRepository.deleteEvidenceFile(fileId, schoolId);
  if (!deleted) throw new AppError(404, 'Evidence file not found');
  await removeFiles([path.resolve(FACILITY_DIR, path.basename(deleted.stored_name))]);
}

export async function downloadEvidenceFile(
  fileId: string,
  user: { id: string; role: UserRole } | undefined,
) {
  const file = await facilityRepository.findEvidenceFileAccess(fileId);
  if (!file) throw new AppError(404, 'File not found');

  if (!file.is_public) {
    if (!user || user.role !== 'school_admin') {
      throw new AppError(404, 'File not found');
    }
    const adminSchoolId = await facilityRepository.findSchoolIdForAdmin(user.id);
    if (adminSchoolId !== file.school_id) {
      throw new AppError(404, 'File not found');
    }
  } else if (user?.role === 'student') {
    const studentSchoolId = await feedbackRepository.findApprovedStudentSchoolId(user.id);
    if (studentSchoolId !== file.school_id) {
      throw new AppError(404, 'File not found');
    }
  }

  return {
    absolutePath: path.resolve(FACILITY_DIR, path.basename(file.stored_name)),
    mimeType: file.mime_type,
    name: file.original_name,
  };
}
