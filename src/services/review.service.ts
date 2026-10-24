import * as reviewRepository from '../repositories/review.repository.js';
import type { ReviewItem, ReviewScope } from '../repositories/review.repository.js';
import type { UserRole } from '../repositories/user.repository.js';
import { AppError } from '../utils/AppError.js';
import type { ReviewDecisionInput } from '../validators/profile.validators.js';

type Reviewer = { id: string; role: UserRole };

async function getScope(reviewer: Reviewer): Promise<ReviewScope> {
  let scope: ReviewScope | null = null;

  if (reviewer.role === 'school_admin') {
    scope = await reviewRepository.findSchoolAdminScope(reviewer.id);
  } else if (reviewer.role === 'board_admin') {
    scope = await reviewRepository.findBoardAdminScope(reviewer.id);
  }

  // Never fall back to "no limits": an unlinked admin sees nothing.
  if (!scope) throw new AppError(403, 'Your account is not linked to a school or board');
  return scope;
}

function toItem(r: ReviewItem) {
  return {
    id:              r.id,
    fullName:        r.full_name,
    classLevel:      r.class_level,
    section:         r.section         ?? null,
    academicYear:    r.academic_year,
    dateOfBirth:     r.date_of_birth   ?? null,
    studentIdNumber: r.student_id_number ?? null,
    guardianName:    r.guardian_name   ?? null,
    photoUrl:        r.photo_url       ?? null,
    idCardUrl:       r.id_card_url     ?? null,
    status:          r.approval_status,
    rejectionReason: r.rejection_reason,
    school:          r.school_name,
    submittedAt:     r.created_at,
  };
}

export async function listStudents(reviewer: Reviewer, status: string) {
  const scope = await getScope(reviewer);
  const items = await reviewRepository.listStudents(scope, status);
  return items.map(toItem);
}

export async function listChildren(reviewer: Reviewer, status: string) {
  const scope = await getScope(reviewer);
  const items = await reviewRepository.listChildren(scope, status);
  return items.map(toItem);
}

export async function decide(
  kind: 'student' | 'child',
  reviewer: Reviewer,
  id: string,
  input: ReviewDecisionInput,
) {
  const scope = await getScope(reviewer);

  const updated = await reviewRepository.decide(kind, {
    id,
    scope,
    decision: input.decision,
    reason: input.decision === 'rejected' ? (input.reason ?? null) : null,
    reviewerId: reviewer.id,
    // School admins can only decide on pending profiles; board admins can override anything.
    onlyPending: reviewer.role === 'school_admin',
  });

  if (!updated) {
    throw new AppError(404, 'Profile not found, already reviewed, or outside your scope');
  }

  return { id, decision: input.decision };
}