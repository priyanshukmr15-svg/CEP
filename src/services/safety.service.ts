import path from 'path';
import * as feedbackRepository from '../repositories/feedback.repository.js';
import * as safetyRepository from '../repositories/safety.repository.js';
import type { ProofRow, SafetyRow } from '../repositories/safety.repository.js';
import type { UserRole } from '../repositories/user.repository.js';
import { AppError } from '../utils/AppError.js';
import { auditLog } from '../utils/auditLog.js';
import { hasValidSignature, maxSizeFor, PROOF_DIR } from '../utils/issueFiles.js';
import type { UploadedFile } from '../utils/issueFiles.js';
import type { CreateSafetyReportInput } from '../validators/extras.validators.js';
import { sendNotification } from './notification.service.js';
import { getBoardIdForAdmin, getSchoolIdForAdmin } from './scope.service.js';

type Actor = { id: string; role: UserRole };

type ProofInfo = {
  note: string;
  submittedAt: Date;
  files: { id: string; name: string; mimeType: string }[];
};

const MAX_REPORTS_PER_DAY = 5;

// ---------- shaping data for the API ----------------------------------------

function toReport(r: SafetyRow, proof: ProofInfo | null, forBoard: boolean) {
  return {
    id: r.id,
    school: r.school_name,
    category: r.category,
    description: r.description,
    status: r.status,
    createdAt: r.created_at,
    overdue: r.overdue,
    routedTo: r.routed_to,
    dueAt: r.due_at,
    proof,
    boardAsked: Boolean(r.board_asked),
    ...(forBoard
      ? {
          reopenNote: r.reopen_note ?? null,
          reopenCount: r.reopen_count ?? 0,
          reporterSharedDetails: Boolean(r.share_details_with_board),
        }
      : {}),
  };
}

// Keeps only the latest proof of each report.
function groupProofs(rows: ProofRow[]): Map<string, ProofInfo> {
  const result = new Map<string, ProofInfo>();
  const latestEvent = new Map<string, string>();
  for (const row of rows) {
    const known = latestEvent.get(row.report_id);
    if (known === undefined) {
      latestEvent.set(row.report_id, row.event_id);
      result.set(row.report_id, { note: row.note ?? '', submittedAt: row.created_at, files: [] });
    } else if (known !== row.event_id) {
      continue;
    }
    if (row.attachment_id && row.original_name && row.mime_type) {
      result.get(row.report_id)?.files.push({
        id: row.attachment_id,
        name: row.original_name,
        mimeType: row.mime_type,
      });
    }
  }
  return result;
}

async function toReports(rows: SafetyRow[], forBoard = false) {
  const proofs = groupProofs(await safetyRepository.proofsFor(rows.map((r) => r.id)));
  return rows.map((r) => toReport(r, proofs.get(r.id) ?? null, forBoard));
}

async function toDetail(row: SafetyRow, forBoard = false) {
  const [proofs, events] = await Promise.all([
    safetyRepository.proofsFor([row.id]),
    safetyRepository.listEvents(row.id),
  ]);
  return {
    ...toReport(row, groupProofs(proofs).get(row.id) ?? null, forBoard),
    // Only the role of the actor is shown, never a name.
    timeline: events.map((e) => ({
      type: e.type,
      actorRole: e.actor_role,
      note: e.note,
      createdAt: e.created_at,
    })),
  };
}

async function notifyMany(userIds: string[], message: { type: string; title: string; message: string; linkUrl: string }) {
  await Promise.all(userIds.map((userId) => sendNotification({ userId, ...message })));
}

// ---------- student / parent -------------------------------------------------

// A report must be tied to a school the reporter is genuinely approved at.
async function resolveSchoolId(user: Actor, childId: string | undefined): Promise<string> {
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

function reporterRole(user: Actor): 'student' | 'parent' {
  return user.role === 'parent' ? 'parent' : 'student';
}

export async function createReport(user: Actor, input: CreateSafetyReportInput) {
  const schoolId = await resolveSchoolId(user, input.childId);

  const recent = await safetyRepository.countRecentByReporter(user.id);
  if (recent >= MAX_REPORTS_PER_DAY) {
    throw new AppError(429, `You can send up to ${MAX_REPORTS_PER_DAY} reports per day. Please try again tomorrow.`);
  }

  const created = await safetyRepository.createReport({
    reporterId: user.id,
    schoolId,
    category: input.category,
    description: input.description,
    actorRole: reporterRole(user),
  });

  if (created.routed_to === 'school') {
    const adminIds = await safetyRepository.listSchoolAdminIds(schoolId);
    await notifyMany(adminIds, {
      type: 'issue_new',
      title: 'New issue reported',
      message: `A ${input.category} issue was reported. You have 7 days to respond.`,
      linkUrl: '/school/issues',
    });
  }

  return { id: created.id, status: created.status, routedTo: created.routed_to };
}

export async function listMine(userId: string) {
  return toReports(await safetyRepository.listMine(userId));
}

export async function myDetail(userId: string, id: string) {
  const row = await safetyRepository.findMine(userId, id);
  if (!row) throw new AppError(404, 'Report not found');
  return toDetail(row);
}

export async function confirmFix(
  user: Actor,
  id: string,
  fixed: boolean,
  note: string | null,
  shareDetails?: boolean,
) {
  const result = await safetyRepository.confirmFix({
    reportId: id,
    reporterId: user.id,
    fixed,
    note,
    actorRole: reporterRole(user),
    shareDetails: fixed ? false : shareDetails ?? false,
  });
  if (!result) throw new AppError(409, 'There is no proof waiting for your confirmation on this report');

  if (!fixed) {
    const adminIds = await safetyRepository.listSchoolAdminIds(result.schoolId);
    await notifyMany(adminIds, {
      type: 'issue_reopened',
      title: 'Issue reopened',
      message: 'The reporter says the issue is not fixed. The board has been alerted.',
      linkUrl: '/school/issues',
    });

    const boardAdminIds = await safetyRepository.listBoardAdminIdsForSchool(result.schoolId);
    await notifyMany(boardAdminIds, {
      type: 'issue_reopened_board',
      title: 'Issue reopened',
      message: 'A safety report has been reopened by the reporter.',
      linkUrl: '/board/safety',
    });
  }
  return { id, status: fixed ? 'resolved' : 'reopened' };
}

// ---------- school admin -----------------------------------------------------

export async function listForSchool(adminId: string, status: string) {
  const schoolId = await getSchoolIdForAdmin(adminId);
  return toReports(await safetyRepository.listForSchool(schoolId, status));
}

export async function schoolDetail(adminId: string, id: string) {
  const schoolId = await getSchoolIdForAdmin(adminId);
  const row = await safetyRepository.findForSchool(schoolId, id);
  if (!row) throw new AppError(404, 'Issue not found');
  return toDetail(row);
}

export async function acknowledge(adminId: string, id: string, note: string | null) {
  const schoolId = await getSchoolIdForAdmin(adminId);
  const result = await safetyRepository.acknowledge({ reportId: id, schoolId, actorId: adminId, note });
  if (!result) throw new AppError(409, 'This issue is not waiting for a response');

  await sendNotification({
    userId: result.reporterId,
    type: 'issue_ack',
    title: 'The school is working on your report',
    message: 'Your school has started working on the issue you reported.',
    linkUrl: '/member/safety',
  });
  return { id, status: 'in_review' };
}

export async function resolveWithProof(adminId: string, id: string, note: string, files: UploadedFile[]) {
  if (files.length === 0) {
    throw new AppError(400, 'Attach at least one proof file (photo, PDF or video)');
  }

  // Check every file's real content and size before touching the database.
  for (const file of files) {
    if (!(await hasValidSignature(file.path, file.mimetype))) {
      throw new AppError(400, `"${file.originalname}" is not a valid ${file.mimetype} file`);
    }
    if (file.size > maxSizeFor(file.mimetype)) {
      throw new AppError(400, `"${file.originalname}" is too large for its type (photos 5 MB, PDFs 10 MB, videos 30 MB)`);
    }
  }

  const schoolId = await getSchoolIdForAdmin(adminId);
  const result = await safetyRepository.submitProof({
    reportId: id,
    schoolId,
    actorId: adminId,
    note,
    files: files.map((f) => ({
      storageKey: f.filename,
      originalName: f.originalname.slice(0, 200),
      mimeType: f.mimetype,
      sizeBytes: f.size,
    })),
  });
  if (!result) throw new AppError(409, 'This issue cannot be resolved in its current state');

  await sendNotification({
    userId: result.reporterId,
    type: 'issue_proof',
    title: 'Proof added: please confirm',
    message: 'Your school says the issue is fixed and added proof. Please check it and confirm.',
    linkUrl: '/member/safety',
  });
  return { id, status: 'proof_submitted' };
}

// ---------- board admin ------------------------------------------------------

export async function listForBoard(adminId: string, status: string) {
  const boardId = await getBoardIdForAdmin(adminId);
  return toReports(await safetyRepository.listForBoard(boardId, status), true);
}

export async function boardDetail(adminId: string, id: string) {
  const boardId = await getBoardIdForAdmin(adminId);
  const row = await safetyRepository.findForBoard(boardId, id);
  if (!row) throw new AppError(404, 'Report not found under your board');
  return toDetail(row, true);
}

export async function revealReporter(adminId: string, id: string) {
  const boardId = await getBoardIdForAdmin(adminId);
  const row = await safetyRepository.revealReporter(id, boardId);
  if (!row) throw new AppError(404, 'Report not found under your board');
  if (!row.share_details_with_board) {
    throw new AppError(403, 'Reporter has not shared their details');
  }

  auditLog({
    actorId: adminId,
    action: 'reporter details viewed',
    entityType: 'safety_report',
    entityId: id,
  });

  return {
    fullName: row.full_name,
    role: row.role,
    classLevel: row.class_level,
    section: row.section,
    guardianName: row.guardian_name,
    email: row.email,
    phone: row.phone,
    school: row.school_name,
  };
}

export async function updateStatus(adminId: string, id: string, status: string) {
  const boardId = await getBoardIdForAdmin(adminId);
  const updated = await safetyRepository.updateStatus({ id, boardId, status, reviewerId: adminId });
  if (!updated) throw new AppError(404, 'Report not found under your board');
  return { id, status };
}

// ---------- proof files ------------------------------------------------------

// Who may open a proof file: the person who reported, the school it belongs to, the board.
export async function openAttachment(user: Actor, attachmentId: string) {
  const file = await safetyRepository.findAttachmentAccess(attachmentId);
  if (!file) throw new AppError(404, 'File not found');

  let allowed = false;
  if (user.role === 'student' || user.role === 'parent') {
    allowed = file.reporter_id === user.id;
  } else if (user.role === 'school_admin') {
    allowed = (await getSchoolIdForAdmin(user.id)) === file.school_id;
  } else if (user.role === 'board_admin') {
    allowed = (await getBoardIdForAdmin(user.id)) === file.board_id;
  }
  if (!allowed) throw new AppError(404, 'File not found');

  return {
    absolutePath: path.resolve(PROOF_DIR, path.basename(file.storage_key)),
    mimeType: file.mime_type,
    name: file.original_name,
  };
}
