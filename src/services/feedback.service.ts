import path from 'path';
import fs from 'fs';
import * as facilityRepository from '../repositories/facility.repository.js';
import * as feedbackRepository from '../repositories/feedback.repository.js';
import * as termRepository from '../repositories/term.repository.js';
import type { FacilityEvidenceFileRow } from '../repositories/facility.repository.js';
import type { QuestionRow } from '../repositories/feedback.repository.js';
import type { UserRole } from '../repositories/user.repository.js';
import { AppError } from '../utils/AppError.js';
import { isUniqueViolation } from '../utils/dbErrors.js';
import type { SubmitFeedbackInput } from '../validators/feedback.validators.js';
import { buildSchoolReport } from './scoring.service.js';

type Submitter = { id: string; role: UserRole };
type AnswerInput = SubmitFeedbackInput['answers'][number];

function audienceFor(role: UserRole): 'student' {
  if (role === 'student') return 'student';
  throw new AppError(403, 'Only students can give feedback');
}

export async function getActiveCycle() {
  const cycle = await feedbackRepository.findActiveCycle();
  if (!cycle) throw new AppError(404, 'There is no active feedback term right now');
  return { id: cycle.id, name: cycle.name, academicYear: cycle.academic_year };
}

export async function getQuestions(user: Submitter) {
  const questions = await feedbackRepository.listQuestions(audienceFor(user.role));
  return questions.map((q) => ({
    id:                 q.id,
    category:           q.category,
    facilityCategory:   q.facility_category,
    text:               q.question_text,
    type:               q.answer_type,
    required:           q.is_required,
    allowNotApplicable: q.allow_not_applicable,
    allowsPhoto:        q.allows_photo,
    followUp: q.parent_question_id
      ? { parentQuestionId: q.parent_question_id, showWhen: q.show_when ?? 'no' }
      : null,
  }));
}

export async function getFormEvidence(user: Submitter) {
  audienceFor(user.role);
  const { schoolId } = await resolveSchool(user);

  const [facilities, allFiles] = await Promise.all([
    facilityRepository.listPublicCategoryFacilities(schoolId),
    facilityRepository.listEvidenceFilesForSchool(schoolId),
  ]);

  const filesByClaim = new Map<string, FacilityEvidenceFileRow[]>();
  for (const file of allFiles) {
    const list = filesByClaim.get(file.claim_id);
    if (list) list.push(file);
    else filesByClaim.set(file.claim_id, [file]);
  }

  const evidence: Record<
    string,
    {
      status: string;
      description: string | null;
      evidenceFiles: { id: string; name: string; mimeType: string; sizeBytes: number }[];
    }
  > = {};

  for (const f of facilities) {
    if (!f.category) continue;
    const files = filesByClaim.get(f.id) ?? [];
    evidence[f.category] = {
      status: f.status,
      description: f.description,
      evidenceFiles: files.map((e) => ({
        id: e.id,
        name: e.original_name,
        mimeType: e.mime_type,
        sizeBytes: e.size_bytes,
      })),
    };
  }

  return evidence;
}

async function resolveSchool(user: Submitter): Promise<{ schoolId: string }> {
  const schoolId = await feedbackRepository.findApprovedStudentSchoolId(user.id);
  if (!schoolId)
    throw new AppError(403, 'Your student profile must be approved before you can give feedback');
  return { schoolId };
}

// Returns the value the parent question answered, mapped to a boolean for follow-up comparison.
function parentQuestionValue(
  answeredValues: Map<string, AnswerInput>,
  parentQuestionId: string,
  showWhen: string,
): boolean {
  const parent = answeredValues.get(parentQuestionId);
  if (!parent) return false;
  if (parent.notApplicable) return showWhen === 'not_applicable';
  const v = parent.value;
  if (showWhen === 'yes')    return v === true;
  if (showWhen === 'no')     return v === false;
  if (showWhen === 'rating_low') return typeof v === 'number' && v <= 2;
  return false;
}

function buildAnswer(
  q: QuestionRow,
  a: AnswerInput,
): { questionId: string; bool: boolean | null; number: number | null; text: string | null; moderation: 'not_needed' | 'pending'; isNotApplicable: boolean } | null {
  // N/A path
  if (a.notApplicable === true) {
    if (!q.allow_not_applicable)
      throw new AppError(400, `The "${q.category}" question does not allow "not applicable"`);
    if (a.value !== null)
      throw new AppError(400, `The "${q.category}" answer must have value null when notApplicable is true`);
    return { questionId: q.id, bool: null, number: null, text: null, moderation: 'not_needed', isNotApplicable: true };
  }

  if (q.answer_type === 'yes_no') {
    if (typeof a.value !== 'boolean')
      throw new AppError(400, `The "${q.category}" question needs a yes/no answer`);
    return { questionId: q.id, bool: a.value, number: null, text: null, moderation: 'not_needed', isNotApplicable: false };
  }
  if (q.answer_type === 'rating') {
    if (typeof a.value !== 'number' || !Number.isInteger(a.value) || a.value < 1 || a.value > 5)
      throw new AppError(400, `The "${q.category}" question needs a rating from 1 to 5`);
    return { questionId: q.id, bool: null, number: a.value, text: null, moderation: 'not_needed', isNotApplicable: false };
  }
  // text
  if (typeof a.value !== 'string')
    throw new AppError(400, `The "${q.category}" question needs a text answer`);
  const text = a.value.trim();
  if (text === '') return null; // optional text, skip
  if (text.length > 500) throw new AppError(400, 'Text answers can be at most 500 characters');
  return { questionId: q.id, bool: null, number: null, text, moderation: 'pending', isNotApplicable: false };
}

export async function submit(user: Submitter, input: SubmitFeedbackInput) {
  const audience = audienceFor(user.role);
  const cycle = await feedbackRepository.findActiveCycle();
  if (!cycle) throw new AppError(404, 'There is no active feedback term right now');

  const { schoolId } = await resolveSchool(user);
  const questions = await feedbackRepository.listQuestions(audience);
  const byId = new Map(questions.map((q) => [q.id, q] as const));

  // Build a lookup of answered inputs for follow-up condition checks.
  const answeredInputs = new Map<string, AnswerInput>(
    input.answers.map((a) => [a.questionId, a] as const),
  );

  const answerRows: { questionId: string; bool: boolean | null; number: number | null; text: string | null; moderation: 'not_needed' | 'pending'; isNotApplicable: boolean }[] = [];
  const answered = new Set<string>();

  for (const a of input.answers) {
    const question = byId.get(a.questionId);
    if (!question) throw new AppError(400, `Unknown question: ${a.questionId}`);
    if (answered.has(question.id)) throw new AppError(400, 'Each question can only be answered once');
    answered.add(question.id);

    // Follow-up validation: only accept if condition is met.
    if (question.parent_question_id !== null) {
      const conditionMet = parentQuestionValue(answeredInputs, question.parent_question_id, question.show_when ?? 'no');
      if (!conditionMet) {
        throw new AppError(400, `Follow-up question "${question.category}" should not be answered because its condition is not met`);
      }
    }

    const row = buildAnswer(question, a);
    if (row) answerRows.push(row);
  }

  // Check required questions: a follow-up is only required when its condition is met.
  const missing: string[] = [];
  for (const q of questions) {
    if (!q.is_required) continue;
    if (answered.has(q.id)) continue;
    if (q.parent_question_id !== null) {
      const conditionMet = parentQuestionValue(answeredInputs, q.parent_question_id, q.show_when ?? 'no');
      if (!conditionMet) continue; // follow-up condition not met, skip
    }
    missing.push(q.category);
  }
  if (missing.length > 0) {
    throw new AppError(400, `Please answer all required questions (${missing.length} missing)`);
  }

  // Validate attachments.
  const attachments: { questionId: string; attachmentId: string }[] = [];
  for (const a of input.answers) {
    if (!a.attachmentIds || a.attachmentIds.length === 0) continue;
    const question = byId.get(a.questionId);
    if (!question?.allows_photo) {
      throw new AppError(400, `Question "${a.questionId}" does not allow photo attachments`);
    }
    for (const attId of a.attachmentIds) {
      const valid = await feedbackRepository.findUnlinkedAttachment(attId, user.id);
      if (!valid) throw new AppError(400, `Attachment ${attId} is invalid or already used`);
      attachments.push({ questionId: a.questionId, attachmentId: attId });
    }
  }

  try {
    const submissionId = await feedbackRepository.createSubmission({
      cycleId: cycle.id,
      schoolId,
      audience,
      submittedBy: user.id,
      childId: null,
      answers: answerRows,
      attachments,
    });
    return { submissionId, term: cycle.name };
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new AppError(409, 'You have already submitted feedback for this term');
    }
    throw error;
  }
}

// ---------- Feature 3: attachment upload ----------------------------------

const PRIVATE_DIR = 'private-uploads/feedback';
const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);
// Magic bytes for JPEG, PNG, WEBP
const MAGIC: Array<{ mime: string; bytes: number[] }> = [
  { mime: 'image/jpeg', bytes: [0xff, 0xd8, 0xff] },
  { mime: 'image/png',  bytes: [0x89, 0x50, 0x4e, 0x47] },
  { mime: 'image/webp', bytes: [0x52, 0x49, 0x46, 0x46] }, // RIFF....WEBP
];

function verifyMagic(buf: Buffer): boolean {
  return MAGIC.some((m) => m.bytes.every((b, i) => buf[i] === b));
}

export async function uploadAttachment(
  user: Submitter,
  file: Express.Multer.File,
): Promise<{ attachmentId: string; filename: string }> {
  if (!ALLOWED_MIME.has(file.mimetype)) {
    throw new AppError(400, 'Only JPEG, PNG and WEBP photos are allowed');
  }
  // Read the first 4 bytes to verify magic.
  const head = Buffer.alloc(4);
  const fd = fs.openSync(file.path, 'r');
  fs.readSync(fd, head, 0, 4, 0);
  fs.closeSync(fd);
  if (!verifyMagic(head)) {
    fs.unlinkSync(file.path);
    throw new AppError(400, 'File content does not match a valid image format');
  }

  const storageKey = path.relative(process.cwd(), file.path);
  const row = await feedbackRepository.createAttachment({
    userId: user.id,
    storageKey,
    mimeType: file.mimetype,
    sizeBytes: file.size,
  });
  return { attachmentId: row.id, filename: file.filename };
}

// ---------- Feature 6: school summary ------------------------------------

const MIN_RESPONSES = 5;

export async function getSchoolSummary(user: Submitter) {
  const schoolId = await feedbackRepository.findApprovedStudentSchoolId(user.id);

  if (!schoolId) {
    throw new AppError(403, 'Your profile must be approved before you can see the school summary');
  }

  // Find the most recent closed term for this school.
  const now = new Date();
  const terms = await termRepository.listTerms();
  const closed = terms
    .filter((t) => !t.is_active && new Date(t.end_date) < now)
    .sort((a, b) => new Date(b.end_date).getTime() - new Date(a.end_date).getTime());

  // If the active term is still open, block.
  const active = terms.find((t) => t.is_active);
  if (active) {
    return {
      available: false,
      reason: 'term_open' as const,
      school: { id: schoolId, name: '' },
      term: active.name,
      overallScore: null,
      categories: [],
      responses: 0,
      confidence: 'no_score' as const,
    };
  }

  if (closed.length === 0) {
    return {
      available: false,
      reason: 'not_enough_responses' as const,
      school: { id: schoolId, name: '' },
      term: null,
      overallScore: null,
      categories: [],
      responses: 0,
      confidence: 'no_score' as const,
    };
  }

  const cycle = closed[0];
  if (!cycle) throw new AppError(500, 'Unexpected missing cycle');

  const report = await buildSchoolReport(schoolId, { id: cycle.id, name: cycle.name });

  if (report.responses.total < MIN_RESPONSES) {
    return {
      available: false,
      reason: 'not_enough_responses' as const,
      school: report.school,
      term: cycle.name,
      overallScore: null,
      categories: report.categories,
      responses: report.responses.total,
      confidence: 'no_score' as const,
    };
  }

  return {
    available: true,
    reason: null,
    school: report.school,
    term: cycle.name,
    overallScore: report.overallScore,
    categories: report.categories,
    responses: report.responses.total,
    confidence: report.responses.confidence,
  };
}
