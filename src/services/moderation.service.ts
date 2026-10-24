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
  reason: string | null,
) {
  const boardId = await getBoardIdForAdmin(adminId);
  const updated = await moderationRepository.decide({
    submissionId,
    questionId,
    boardId,
    decision,
    reason: decision === 'rejected' ? reason : null,
  });
  if (!updated) {
    throw new AppError(404, 'Comment not found, already reviewed, or not under your board');
  }

  // Notify submitter when their comment is rejected.
  if (decision === 'rejected') {
    try {
      const submitterId = await moderationRepository.findSubmitterIdForAnswer(submissionId, questionId);
      if (submitterId) {
        const { sendNotification } = await import('./notification.service.js');
        await sendNotification({
          userId: submitterId,
          type: 'moderation',
          title: 'Your comment was not approved',
          message: reason
            ? `Reason: ${reason}`
            : 'Your free-text comment was reviewed and not approved for display.',
          linkUrl: `/member/history`,
        });
      }
    } catch {
      // Non-fatal: notification failure must never break moderation.
    }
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