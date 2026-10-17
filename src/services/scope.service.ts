import * as facilityRepository from '../repositories/facility.repository.js';
import * as reviewRepository from '../repositories/review.repository.js';
import { AppError } from '../utils/AppError.js';

// Finds which board or school an admin account belongs to.
export async function getBoardIdForAdmin(adminId: string): Promise<string> {
  const scope = await reviewRepository.findBoardAdminScope(adminId);
  if (!scope?.boardId) throw new AppError(403, 'Your account is not linked to a board');
  return scope.boardId;
}

export async function getSchoolIdForAdmin(adminId: string): Promise<string> {
  const schoolId = await facilityRepository.findSchoolIdForAdmin(adminId);
  if (!schoolId) throw new AppError(403, 'Your account is not linked to a school');
  return schoolId;
}