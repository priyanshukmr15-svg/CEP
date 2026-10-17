import * as feedbackRepository from '../repositories/feedback.repository.js';
import * as safetyRepository from '../repositories/safety.repository.js';
import type { SafetyRow } from '../repositories/safety.repository.js';
import type { UserRole } from '../repositories/user.repository.js';
import { AppError } from '../utils/AppError.js';
import type { CreateSafetyReportInput } from '../validators/extras.validators.js';
import { getBoardIdForAdmin } from './scope.service.js';

type Reporter = { id: string; role: UserRole };

function toReport(r: SafetyRow) {
  return {
    id: r.id,
    school: r.school_name,
    category: r.category,
    description: r.description,
    status: r.status,
    createdAt: r.created_at,
    overdue: r.overdue,
  };
}

// A report must be tied to a school the reporter is genuinely approved at.
async function resolveSchoolId(user: Reporter, childId: string | undefined): Promise<string> {
  if (user.role === 'student') {
    if (childId) throw new AppError(400, 'Students must not send a childId');
    const schoolId = await feedbackRepository.findApprovedStudentSchoolId(user.id);
    if (!schoolId) {
      throw new AppError(403, 'Your student profile must be approved before you can send a report');
    }
    return schoolId;
  }

  if (!childId) throw new AppError(400, 'childId is required for parent reports');
  const schoolId = await feedbackRepository.findApprovedChildSchoolId(user.id, childId);
  if (!schoolId) throw new AppError(403, 'Child not found, or not approved yet');
  return schoolId;
}

export async function createReport(user: Reporter, input: CreateSafetyReportInput) {
  const schoolId = await resolveSchoolId(user, input.childId);
  return safetyRepository.createReport({
    reporterId: user.id,
    schoolId,
    category: input.category,
    description: input.description,
  });
}

export async function listMine(userId: string) {
  const reports = await safetyRepository.listMine(userId);
  return reports.map(toReport);
}

export async function listForBoard(adminId: string, status: string) {
  const boardId = await getBoardIdForAdmin(adminId);
  const reports = await safetyRepository.listForBoard(boardId, status);
  return reports.map(toReport);
}

export async function updateStatus(adminId: string, id: string, status: string) {
  const boardId = await getBoardIdForAdmin(adminId);
  const updated = await safetyRepository.updateStatus({ id, boardId, status, reviewerId: adminId });
  if (!updated) throw new AppError(404, 'Report not found under your board');
  return { id, status };
}