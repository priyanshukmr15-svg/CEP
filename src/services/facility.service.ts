import * as facilityRepository from '../repositories/facility.repository.js';
import type { FacilityRow } from '../repositories/facility.repository.js';
import { AppError } from '../utils/AppError.js';
import type { SaveFacilityInput } from '../validators/facility.validators.js';

function toFacility(f: FacilityRow) {
  return {
    category: f.category,
    status: f.status,
    description: f.description,
    isPublic: f.is_public,
    claimedOn: f.claimed_on,
  };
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