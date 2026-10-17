import * as feedbackRepository from '../repositories/feedback.repository.js';
import * as moderationRepository from '../repositories/moderation.repository.js';
import { AppError } from '../utils/AppError.js';
import { getBoardIdForAdmin, getSchoolIdForAdmin } from './scope.service.js';

export async function listPending(adminId: string) {
  const boardId = await getBoardIdForAdmin(adminId);
  const comments = await moderationRepository.listPending(boardId);
  return comments.map((c) => ({
    submissionId: c.submission_id,
    questionId: c.question_id,
    text: c.answer_text,
    school: c.school_name,
    audience: c.audience,
  }));
}

export async function decide(
  adminId: string,
  submissionId: string,
  questionId: string,
  decision: 'approved' | 'rejected',
) {
  const boardId = await getBoardIdForAdmin(adminId);
  const updated = await moderationRepository.decide({ submissionId, questionId, boardId, decision });
  if (!updated) {
    throw new AppError(404, 'Comment not found, already reviewed, or not under your board');
  }
  return { submissionId, questionId, decision };
}

// What a school sees: approved comments only, with no names and no link to any person.
export async function listApprovedForSchool(adminId: string) {
  const schoolId = await getSchoolIdForAdmin(adminId);
  const cycle = await feedbackRepository.findActiveCycle();
  if (!cycle) throw new AppError(404, 'There is no active feedback term right now');
  return moderationRepository.listApproved(schoolId, cycle.id);
}