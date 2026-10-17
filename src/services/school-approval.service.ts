import * as approvalRepository from '../repositories/school-approval.repository.js';
import { AppError } from '../utils/AppError.js';
import type { ReviewDecisionInput } from '../validators/profile.validators.js';
import { getBoardIdForAdmin } from './scope.service.js';

export async function listForBoard(adminId: string, status: string) {
  const boardId = await getBoardIdForAdmin(adminId);
  const schools = await approvalRepository.listByStatus(boardId, status);
  return schools.map((s) => ({
    id: s.id,
    name: s.name,
    udiseCode: s.udise_code,
    city: s.city,
    district: s.district,
    state: s.state,
    schoolType: s.school_type,
    classFrom: s.class_from,
    classTo: s.class_to,
    registeredAt: s.created_at,
    principal: s.admin_name,
    principalEmail: s.admin_email,
  }));
}

export async function decide(adminId: string, schoolId: string, input: ReviewDecisionInput) {
  const boardId = await getBoardIdForAdmin(adminId);
  const updated = await approvalRepository.decide({
    id: schoolId,
    boardId,
    decision: input.decision,
    reason: input.decision === 'rejected' ? (input.reason ?? null) : null,
    reviewerId: adminId,
  });
  if (!updated) throw new AppError(404, 'School not found under your board');
  return { id: schoolId, decision: input.decision };
}

export async function getMine(adminId: string) {
  const school = await approvalRepository.findForAdmin(adminId);
  if (!school) throw new AppError(404, 'Your account is not linked to a school');
  return {
    id: school.id,
    name: school.name,
    status: school.approval_status,
    rejectionReason: school.rejection_reason,
  };
}