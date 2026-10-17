import * as historyRepository from '../repositories/history.repository.js';
import type { HistoryRow } from '../repositories/history.repository.js';
import { AppError } from '../utils/AppError.js';

function toItem(r: HistoryRow) {
  return {
    id: r.id,
    term: r.term_name,
    academicYear: r.academic_year,
    school: r.school_name,
    child: r.child_name,
    submittedAt: r.submitted_at,
  };
}

export async function listHistory(userId: string) {
  const rows = await historyRepository.listForUser(userId);
  return rows.map(toItem);
}

// People can read back their own answers (and nobody else can).
export async function getSubmission(userId: string, submissionId: string) {
  const header = await historyRepository.findOwn(userId, submissionId);
  if (!header) throw new AppError(404, 'Submission not found');

  const answers = await historyRepository.listAnswers(submissionId);
  return {
    ...toItem(header),
    answers: answers.map((a) => ({
      category: a.category,
      question: a.question_text,
      answer:
        a.answer_type === 'yes_no'
          ? a.answer_bool
          : a.answer_type === 'rating'
            ? a.answer_number
            : a.answer_text,
      commentStatus: a.answer_type === 'text' ? a.moderation_status : null,
    })),
  };
}