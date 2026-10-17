import * as feedbackRepository from '../repositories/feedback.repository.js';
import type { NewAnswer, QuestionRow } from '../repositories/feedback.repository.js';
import type { UserRole } from '../repositories/user.repository.js';
import { AppError } from '../utils/AppError.js';
import { isUniqueViolation } from '../utils/dbErrors.js';
import type { SubmitFeedbackInput } from '../validators/feedback.validators.js';

type Submitter = { id: string; role: UserRole };
type AnswerInput = SubmitFeedbackInput['answers'][number];

function audienceFor(role: UserRole): 'student' | 'parent' {
  if (role === 'student') return 'student';
  if (role === 'parent') return 'parent';
  throw new AppError(403, 'Only students and parents can give feedback');
}

export async function getActiveCycle() {
  const cycle = await feedbackRepository.findActiveCycle();
  if (!cycle) throw new AppError(404, 'There is no active feedback term right now');
  return { id: cycle.id, name: cycle.name, academicYear: cycle.academic_year };
}

export async function getQuestions(user: Submitter) {
  const questions = await feedbackRepository.listQuestions(audienceFor(user.role));
  return questions.map((q) => ({
    id: q.id,
    category: q.category,
    text: q.question_text,
    type: q.answer_type,
    required: q.is_required,
  }));
}

// Works out which school this feedback is for, and checks the person is allowed.
async function resolveSchool(
  user: Submitter,
  audience: 'student' | 'parent',
  childId: string | undefined,
): Promise<{ schoolId: string; childId: string | null }> {
  if (audience === 'student') {
    if (childId) throw new AppError(400, 'Students must not send a childId');
    const schoolId = await feedbackRepository.findApprovedStudentSchoolId(user.id);
    if (!schoolId) {
      throw new AppError(403, 'Your student profile must be approved before you can give feedback');
    }
    return { schoolId, childId: null };
  }

  if (!childId) throw new AppError(400, 'childId is required for parent feedback');
  const schoolId = await feedbackRepository.findApprovedChildSchoolId(user.id, childId);
  if (!schoolId) throw new AppError(403, 'Child not found, or not approved yet');
  return { schoolId, childId };
}

// Checks one answer matches its question type and turns it into a database row.
function buildAnswer(q: QuestionRow, a: AnswerInput): NewAnswer | null {
  if (q.answer_type === 'yes_no') {
    if (typeof a.value !== 'boolean') {
      throw new AppError(400, `The "${q.category}" question needs a yes/no answer`);
    }
    return { questionId: q.id, bool: a.value, number: null, text: null, moderation: 'not_needed' };
  }

  if (q.answer_type === 'rating') {
    if (typeof a.value !== 'number' || !Number.isInteger(a.value) || a.value < 1 || a.value > 5) {
      throw new AppError(400, `The "${q.category}" question needs a rating from 1 to 5`);
    }
    return { questionId: q.id, bool: null, number: a.value, text: null, moderation: 'not_needed' };
  }

  // text answer
  if (typeof a.value !== 'string') {
    throw new AppError(400, `The "${q.category}" question needs a text answer`);
  }
  const text = a.value.trim();
  if (text === '') return null;
  if (text.length > 500) throw new AppError(400, 'Text answers can be at most 500 characters');
  // Free text must be moderated before it is ever shown anywhere.
  return { questionId: q.id, bool: null, number: null, text, moderation: 'pending' };
}

export async function submit(user: Submitter, input: SubmitFeedbackInput) {
  const audience = audienceFor(user.role);

  const cycle = await feedbackRepository.findActiveCycle();
  if (!cycle) throw new AppError(404, 'There is no active feedback term right now');

  const { schoolId, childId } = await resolveSchool(user, audience, input.childId);

  const questions = await feedbackRepository.listQuestions(audience);
  const byId = new Map(questions.map((q) => [q.id, q] as const));

  const answerRows: NewAnswer[] = [];
  const answered = new Set<string>();

  for (const a of input.answers) {
    const question = byId.get(a.questionId);
    if (!question) throw new AppError(400, 'One of the answers is for an unknown question');
    if (answered.has(question.id)) {
      throw new AppError(400, 'Each question can only be answered once');
    }
    answered.add(question.id);

    const row = buildAnswer(question, a);
    if (row) answerRows.push(row);
  }

  const missing = questions.filter((q) => q.is_required && !answered.has(q.id));
  if (missing.length > 0) {
    throw new AppError(400, `Please answer all required questions (${missing.length} missing)`);
  }

  try {
    const submissionId = await feedbackRepository.createSubmission({
      cycleId: cycle.id,
      schoolId,
      audience,
      submittedBy: user.id,
      childId,
      answers: answerRows,
    });
    return { submissionId, term: cycle.name };
  } catch (error) {
    // The database allows only one submission per person (or child) per term.
    if (isUniqueViolation(error)) {
      throw new AppError(409, 'You have already submitted feedback for this term');
    }
    throw error;
  }
}