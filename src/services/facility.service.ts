import * as facilityRepository from '../repositories/facility.repository.js';
import type { FacilityRow } from '../repositories/facility.repository.js';
import { AppError } from '../utils/AppError.js';
import { getConstraint, isUniqueViolation } from '../utils/dbErrors.js';
import type {
  CreateCustomFacilityInput,
  SaveFacilityInput,
  UpdateCustomFacilityInput,
} from '../validators/facility.validators.js';

function toFacility(f: FacilityRow) {
  return {
    id: f.id,
    category: f.category,
    name: f.custom_name ?? f.category,
    isCustom: f.custom_name !== null,
    status: f.status,
    description: f.description,
    isPublic: f.is_public,
    claimedOn: f.claimed_on,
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
  const facility = await facilityRepository.upsertFacility({
    schoolId,
    category: input.category,
    status: input.status,
    description: input.description ?? null,
    isPublic: input.isPublic,
  });
  return toFacility(facility);
}

export async function listFacilities(adminId: string) {
  const schoolId = await getSchoolId(adminId);
  const facilities = await facilityRepository.listFacilities(schoolId);
  return facilities.map(toFacility);
}

export async function createCustomFacility(adminId: string, input: CreateCustomFacilityInput) {
  const schoolId = await getSchoolId(adminId);
  try {
    return toFacility(await facilityRepository.createCustomFacility({
      schoolId,
      name: input.name,
      description: input.description ?? null,
      status: input.status,
      isPublic: input.isPublic,
    }));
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
    return toFacility(facility);
  } catch (error) {
    throwDuplicateName(error);
  }
}

export async function deleteCustomFacility(adminId: string, facilityId: string) {
  const schoolId = await getSchoolId(adminId);
  const deleted = await facilityRepository.deleteCustomFacility(schoolId, facilityId);
  if (!deleted) throw new AppError(404, 'Custom facility not found');
}