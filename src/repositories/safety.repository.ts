import { pool } from '../config/db.js';

export type SafetyRow = {
  id: string;
  school_name: string;
  category: string;
  description: string;
  status: string;
  created_at: Date;
  overdue: boolean;
  routed_to: string;
  due_at: Date;
  share_details_with_board?: boolean;
  board_asked?: boolean;
  reopen_note?: string | null;
  reopen_count?: number;
};

export type EventRow = { type: string; actor_role: string; note: string | null; created_at: Date };

export type ProofRow = {
  report_id: string;
  event_id: string;
  note: string | null;
  created_at: Date;
  attachment_id: string | null;
  original_name: string | null;
  mime_type: string | null;
};

export type NewProofFile = { storageKey: string; originalName: string; mimeType: string; sizeBytes: number };

export type AttachmentAccessRow = {
  storage_key: string;
  mime_type: string;
  original_name: string;
  reporter_id: string;
  school_id: string;
  board_id: string;
};

// "overdue" = still unresolved after the 7 day deadline (due_at).
const OVERDUE = `(r.status IN ('open', 'in_review', 'reopened') AND r.due_at < now())`;
const BOARD_ASKED = `EXISTS (SELECT 1 FROM board_questions bq WHERE bq.report_id = r.id)`;

// The reporter's identity is deliberately NEVER selected here.
const COLUMNS = `r.id, s.name AS school_name, r.category, r.description, r.status, r.created_at,
                 r.routed_to, r.due_at, ${OVERDUE} AS overdue, r.share_details_with_board,
                 ${BOARD_ASKED} AS board_asked`;

// ---------------------------------------------------------------------------
// Creating a report
// ---------------------------------------------------------------------------

type NewReport = {
  reporterId: string;
  schoolId: string;
  category: string;
  description: string;
  actorRole: 'student' | 'parent';
};

// Routing rule: bullying/safety go straight to the board; so does any report for a school
// that has no school admin account. Everything else goes to the school first.
export async function createReport(
  input: NewReport,
): Promise<{ id: string; status: string; routed_to: string }> {
  const result = await pool.query<{ id: string; status: string; routed_to: string }>(
    `WITH new_report AS (
       INSERT INTO safety_reports (reporter_id, school_id, category, description, routed_to)
       VALUES ($1::uuid, $2::uuid, $3::text, $4::text,
         CASE WHEN $3::text IN ('safety', 'bullying')
                OR NOT EXISTS (SELECT 1 FROM school_admins sa WHERE sa.school_id = $2::uuid)
              THEN 'board' ELSE 'school' END)
       RETURNING id, status, routed_to
     ), ev AS (
       INSERT INTO safety_report_events (report_id, actor_user_id, actor_role, type)
       SELECT id, $1::uuid, $5::text, 'reported' FROM new_report
     )
     SELECT id, status, routed_to FROM new_report`,
    [input.reporterId, input.schoolId, input.category, input.description, input.actorRole],
  );
  const row = result.rows[0];
  if (!row) throw new Error('Insert returned no row');
  return row;
}

export async function countRecentByReporter(reporterId: string): Promise<number> {
  const result = await pool.query<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM safety_reports
     WHERE reporter_id = $1 AND created_at > now() - interval '24 hours'`,
    [reporterId],
  );
  return parseInt(result.rows[0]?.count ?? '0', 10);
}

// ---------------------------------------------------------------------------
// Reading reports
// ---------------------------------------------------------------------------

export async function listMine(userId: string): Promise<SafetyRow[]> {
  const result = await pool.query<SafetyRow>(
    `SELECT ${COLUMNS}
     FROM safety_reports r
     JOIN schools s ON s.id = r.school_id
     WHERE r.reporter_id = $1
     ORDER BY r.created_at DESC`,
    [userId],
  );
  return result.rows;
}

export async function findMine(userId: string, id: string): Promise<SafetyRow | null> {
  const result = await pool.query<SafetyRow>(
    `SELECT ${COLUMNS}
     FROM safety_reports r
     JOIN schools s ON s.id = r.school_id
     WHERE r.id = $2::uuid AND r.reporter_id = $1::uuid`,
    [userId, id],
  );
  return result.rows[0] ?? null;
}

export async function listForSchool(schoolId: string, status: string): Promise<SafetyRow[]> {
  const result = await pool.query<SafetyRow>(
    `SELECT ${COLUMNS}
     FROM safety_reports r
     JOIN schools s ON s.id = r.school_id
     WHERE r.school_id = $1 AND r.routed_to = 'school' AND r.status = $2
     ORDER BY r.due_at
     LIMIT 100`,
    [schoolId, status],
  );
  return result.rows;
}

export async function findForSchool(schoolId: string, id: string): Promise<SafetyRow | null> {
  const result = await pool.query<SafetyRow>(
    `SELECT ${COLUMNS}
     FROM safety_reports r
     JOIN schools s ON s.id = r.school_id
     WHERE r.id = $2::uuid AND r.school_id = $1::uuid AND r.routed_to = 'school'`,
    [schoolId, id],
  );
  return result.rows[0] ?? null;
}

// The board sees: reports sent straight to it, plus school reports that were
// reopened, are overdue, or already have proof / a final result.
export async function listForBoard(boardId: string, status: string): Promise<SafetyRow[]> {
  const result = await pool.query<SafetyRow>(
    `SELECT ${COLUMNS},
            (SELECT e.note FROM safety_report_events e WHERE e.report_id = r.id AND e.type = 'reopened' ORDER BY e.created_at DESC, e.id DESC LIMIT 1) AS reopen_note,
            (SELECT COUNT(*)::int FROM safety_report_events e WHERE e.report_id = r.id AND e.type = 'reopened') AS reopen_count
     FROM safety_reports r
     JOIN schools s ON s.id = r.school_id
     WHERE s.board_id = $1 AND r.status = $2
       AND (r.routed_to = 'board'
            OR r.status IN ('reopened', 'proof_submitted', 'resolved', 'dismissed')
            OR ${OVERDUE})
     ORDER BY r.created_at
     LIMIT 100`,
    [boardId, status],
  );
  return result.rows;
}

export async function findForBoard(boardId: string, id: string): Promise<SafetyRow | null> {
  const result = await pool.query<SafetyRow>(
    `SELECT ${COLUMNS},
            (SELECT e.note FROM safety_report_events e WHERE e.report_id = r.id AND e.type = 'reopened' ORDER BY e.created_at DESC, e.id DESC LIMIT 1) AS reopen_note,
            (SELECT COUNT(*)::int FROM safety_report_events e WHERE e.report_id = r.id AND e.type = 'reopened') AS reopen_count
     FROM safety_reports r
     JOIN schools s ON s.id = r.school_id
     WHERE r.id = $2::uuid AND s.board_id = $1::uuid`,
    [boardId, id],
  );
  return result.rows[0] ?? null;
}

export async function listEvents(reportId: string): Promise<EventRow[]> {
  const result = await pool.query<EventRow>(
    `SELECT type, actor_role, note, created_at
     FROM safety_report_events
     WHERE report_id = $1
     ORDER BY created_at, id`,
    [reportId],
  );
  return result.rows;
}

// Proof files, newest proof first.
export async function proofsFor(reportIds: string[]): Promise<ProofRow[]> {
  if (reportIds.length === 0) return [];
  const result = await pool.query<ProofRow>(
    `SELECT e.report_id, e.id AS event_id, e.note, e.created_at,
            a.id AS attachment_id, a.original_name, a.mime_type
     FROM safety_report_events e
     LEFT JOIN safety_report_attachments a ON a.event_id = e.id
     WHERE e.type = 'proof_submitted' AND e.report_id = ANY($1::uuid[])
     ORDER BY e.created_at DESC, a.created_at`,
    [reportIds],
  );
  return result.rows;
}

export async function listSchoolAdminIds(schoolId: string): Promise<string[]> {
  const result = await pool.query<{ user_id: string }>(
    `SELECT user_id FROM school_admins WHERE school_id = $1`,
    [schoolId],
  );
  return result.rows.map((r) => r.user_id);
}

// ---------------------------------------------------------------------------
// School actions
// ---------------------------------------------------------------------------

// School starts working on it: open/reopened -> in_review. Returns the reporter id, or null.
export async function acknowledge(input: {
  reportId: string;
  schoolId: string;
  actorId: string;
  note: string | null;
}): Promise<{ reporterId: string } | null> {
  const result = await pool.query<{ reporter_id: string }>(
    `WITH upd AS (
       UPDATE safety_reports
       SET status = 'in_review', resolved_at = NULL
       WHERE id = $1::uuid AND school_id = $2::uuid AND routed_to = 'school'
         AND status IN ('open', 'reopened')
       RETURNING id, reporter_id
     ), ev AS (
       INSERT INTO safety_report_events (report_id, actor_user_id, actor_role, type, note)
       SELECT id, $3::uuid, 'school_admin', 'acknowledged', $4::text FROM upd
     )
     SELECT reporter_id FROM upd`,
    [input.reportId, input.schoolId, input.actorId, input.note],
  );
  const row = result.rows[0];
  return row ? { reporterId: row.reporter_id } : null;
}

// School resolves WITH proof: report + history entry + files are saved together or not at all.
export async function submitProof(input: {
  reportId: string;
  schoolId: string;
  actorId: string;
  note: string;
  files: NewProofFile[];
}): Promise<{ reporterId: string } | null> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const updated = await client.query<{ reporter_id: string }>(
      `UPDATE safety_reports
       SET status = 'proof_submitted', resolved_at = NULL
       WHERE id = $1::uuid AND school_id = $2::uuid AND routed_to = 'school'
         AND status IN ('open', 'in_review', 'reopened')
       RETURNING reporter_id`,
      [input.reportId, input.schoolId],
    );
    const report = updated.rows[0];
    if (!report) {
      await client.query('ROLLBACK');
      return null;
    }

    const event = await client.query<{ id: string }>(
      `INSERT INTO safety_report_events (report_id, actor_user_id, actor_role, type, note)
       VALUES ($1::uuid, $2::uuid, 'school_admin', 'proof_submitted', $3::text)
       RETURNING id`,
      [input.reportId, input.actorId, input.note],
    );
    const eventId = event.rows[0]?.id;
    if (!eventId) throw new Error('Event insert returned no row');

    for (const file of input.files) {
      await client.query(
        `INSERT INTO safety_report_attachments
           (report_id, event_id, storage_key, original_name, mime_type, size_bytes, uploaded_by)
         VALUES ($1::uuid, $2::uuid, $3::text, $4::text, $5::text, $6::int, $7::uuid)`,
        [input.reportId, eventId, file.storageKey, file.originalName, file.mimeType, file.sizeBytes, input.actorId],
      );
    }

    await client.query('COMMIT');
    return { reporterId: report.reporter_id };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

// ---------------------------------------------------------------------------
// Student / parent confirms the fix (or says it is not fixed)
// ---------------------------------------------------------------------------

export async function confirmFix(input: {
  reportId: string;
  reporterId: string;
  fixed: boolean;
  note: string | null;
  actorRole: 'student' | 'parent';
  shareDetails?: boolean;
}): Promise<{ schoolId: string } | null> {
  const result = await pool.query<{ school_id: string }>(
    `WITH upd AS (
       UPDATE safety_reports
       SET status = CASE WHEN $3::boolean THEN 'resolved' ELSE 'reopened' END,
           resolved_at = CASE WHEN $3::boolean THEN now() ELSE NULL END,
           share_details_with_board = CASE WHEN NOT $3::boolean THEN COALESCE($6::boolean, false) ELSE share_details_with_board END
       WHERE id = $1::uuid AND reporter_id = $2::uuid AND status = 'proof_submitted'
       RETURNING id, school_id
     ), ev AS (
       INSERT INTO safety_report_events (report_id, actor_user_id, actor_role, type, note)
       SELECT id, $2::uuid, $5::text, CASE WHEN $3::boolean THEN 'confirmed_fixed' ELSE 'reopened' END, $4::text
       FROM upd
     )
     SELECT school_id FROM upd`,
    [input.reportId, input.reporterId, input.fixed, input.note, input.actorRole, input.shareDetails ?? false],
  );
  const row = result.rows[0];
  return row ? { schoolId: row.school_id } : null;
}

export type RevealReporterRow = {
  id: string;
  share_details_with_board: boolean;
  full_name: string;
  role: string;
  email: string | null;
  phone: string | null;
  school_name: string;
  class_level: number | null;
  section: string | null;
  guardian_name: string | null;
};

export async function revealReporter(reportId: string, boardId: string): Promise<RevealReporterRow | null> {
  const result = await pool.query<RevealReporterRow>(
    `SELECT
       r.id,
       r.share_details_with_board,
       u.full_name,
       u.role,
       u.email,
       u.phone,
       s.name AS school_name,
       COALESCE(sp.class_level, c.class_level) AS class_level,
       sp.section,
       sp.guardian_name
     FROM safety_reports r
     JOIN schools s ON s.id = r.school_id
     JOIN users u ON u.id = r.reporter_id
     LEFT JOIN student_profiles sp ON sp.user_id = u.id
     LEFT JOIN children c ON c.parent_id = u.id AND c.school_id = r.school_id
     WHERE r.id = $1::uuid AND s.board_id = $2::uuid`,
    [reportId, boardId],
  );
  return result.rows[0] ?? null;
}

export async function listBoardAdminIdsForSchool(schoolId: string): Promise<string[]> {
  const result = await pool.query<{ user_id: string }>(
    `SELECT ba.user_id
     FROM board_admins ba
     JOIN schools s ON s.board_id = ba.board_id
     WHERE s.id = $1::uuid`,
    [schoolId],
  );
  return result.rows.map((r) => r.user_id);
}

// ---------------------------------------------------------------------------
// Board actions (existing behaviour, now also written to the history)
// ---------------------------------------------------------------------------

type StatusUpdate = { id: string; boardId: string; status: string; reviewerId: string };

export async function updateStatus(input: StatusUpdate): Promise<boolean> {
  const result = await pool.query(
    `WITH upd AS (
       UPDATE safety_reports r
       SET status = $3::text,
           resolved_by = CASE WHEN $3::text IN ('resolved', 'dismissed') THEN $4::uuid ELSE NULL END,
           resolved_at = CASE WHEN $3::text IN ('resolved', 'dismissed') THEN now() ELSE NULL END
       FROM schools s
       WHERE r.id = $1::uuid
         AND s.id = r.school_id
         AND s.board_id = $2::uuid
       RETURNING r.id
     )
     INSERT INTO safety_report_events (report_id, actor_user_id, actor_role, type)
     SELECT id, $4::uuid, 'board_admin',
            CASE $3::text WHEN 'in_review' THEN 'board_review'
                          WHEN 'resolved' THEN 'board_resolved'
                          ELSE 'board_dismissed' END
     FROM upd`,
    [input.id, input.boardId, input.status, input.reviewerId],
  );
  return (result.rowCount ?? 0) > 0;
}

// ---------------------------------------------------------------------------
// Proof file access check
// ---------------------------------------------------------------------------

export async function findAttachmentAccess(attachmentId: string): Promise<AttachmentAccessRow | null> {
  const result = await pool.query<AttachmentAccessRow>(
    `SELECT a.storage_key, a.mime_type, a.original_name,
            r.reporter_id, r.school_id, s.board_id
     FROM safety_report_attachments a
     JOIN safety_reports r ON r.id = a.report_id
     JOIN schools s ON s.id = r.school_id
     WHERE a.id = $1::uuid`,
    [attachmentId],
  );
  return result.rows[0] ?? null;
}
