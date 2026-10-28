import * as questionRepo from '../repositories/question.repository.js';
import type { BoardQuestionRow } from '../repositories/question.repository.js';
import * as safetyRepo from '../repositories/safety.repository.js';
import { AppError } from '../utils/AppError.js';
import type { CreateBoardQuestionInput } from '../validators/question.validators.js';
import { sendNotification } from './notification.service.js';
import { getBoardIdForAdmin, getSchoolIdForAdmin } from './scope.service.js';

function toQuestionDTO(r: BoardQuestionRow) {
  return {
    id: r.id,
    schoolId: r.school_id,
    schoolName: r.school_name,
    trigger: r.trigger,
    reportId: r.report_id,
    cycleId: r.cycle_id,
    question: r.question,
    dueAt: r.due_at,
    answer: r.answer,
    answeredAt: r.answered_at,
    createdAt: r.created_at,
    status: r.status,
  };
}

export async function createQuestion(adminId: string, input: CreateBoardQuestionInput) {
  const boardId = await getBoardIdForAdmin(adminId);
  let schoolId: string;
  let reportId: string | null = null;
  let cycleId: string | null = null;

  if (input.trigger === 'report') {
    if (!input.reportId) throw new AppError(400, 'reportId is required for report questions');
    const match = await questionRepo.findReportSchool(input.reportId, boardId);
    if (!match) throw new AppError(404, 'Report not found under your board');
    schoolId = match.schoolId;
    reportId = input.reportId;
  } else if (input.trigger === 'score_drop') {
    if (!input.schoolId || !input.cycleId) {
      throw new AppError(400, 'schoolId and cycleId are required for score drop questions');
    }
    const match = await questionRepo.checkSchoolBelongsToBoard(input.schoolId, boardId);
    if (!match) throw new AppError(404, 'School not found under your board');
    schoolId = match.schoolId;
    cycleId = input.cycleId;
  } else if (input.trigger === 'general') {
    if (!input.schoolId) {
      throw new AppError(400, 'schoolId is required for general questions');
    }
    const match = await questionRepo.checkSchoolBelongsToBoard(input.schoolId, boardId);
    if (!match) throw new AppError(404, 'School not found under your board');
    schoolId = match.schoolId;
  } else {
    throw new AppError(400, 'Invalid trigger type');
  }

  let row: BoardQuestionRow;
  try {
    row = await questionRepo.createQuestion({
      schoolId,
      trigger: input.trigger,
      reportId,
      cycleId,
      askedBy: adminId,
      question: input.question,
    });
  } catch (err: unknown) {
    if (typeof err === 'object' && err !== null && 'code' in err && (err as { code: string }).code === '23505') {
      throw new AppError(409, 'An unanswered question already exists for this report or cycle');
    }
    throw err;
  }

  const schoolAdminIds = await safetyRepo.listSchoolAdminIds(schoolId);
  await Promise.all(
    schoolAdminIds.map((userId) =>
      sendNotification({
        userId,
        type: 'board_question_new',
        title: 'New question from board',
        message: 'The board has asked a question. You have 3 days to respond.',
        linkUrl: '/school/issues',
      }),
    ),
  );

  return toQuestionDTO(row);
}

export async function listForBoard(adminId: string, status?: 'open' | 'answered' | 'no_response') {
  const boardId = await getBoardIdForAdmin(adminId);
  const rows = await questionRepo.listForBoard(boardId, status);
  return rows.map(toQuestionDTO);
}

export async function listForSchool(adminId: string) {
  const schoolId = await getSchoolIdForAdmin(adminId);
  const rows = await questionRepo.listForSchool(schoolId);
  return rows.map(toQuestionDTO);
}

export async function answerQuestion(adminId: string, questionId: string, answer: string) {
  const schoolId = await getSchoolIdForAdmin(adminId);
  const existing = await questionRepo.findQuestionForSchool(questionId, schoolId);
  if (!existing) throw new AppError(404, 'Question not found');
  if (existing.answer !== null) {
    throw new AppError(409, 'This question has already been answered');
  }

  const row = await questionRepo.answerQuestion({
    questionId,
    schoolId,
    answer,
    answeredBy: adminId,
  });
  if (!row) throw new AppError(409, 'Could not answer question');

  const boardAdminIds = await safetyRepo.listBoardAdminIdsForSchool(schoolId);
  await Promise.all(
    boardAdminIds.map((userId) =>
      sendNotification({
        userId,
        type: 'board_question_answered',
        title: 'School answered board question',
        message: `${row.school_name} has answered your question.`,
        linkUrl: '/board/questions',
      }),
    ),
  );

  return toQuestionDTO(row);
}

