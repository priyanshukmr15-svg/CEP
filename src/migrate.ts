/**
 * Minimal migration runner.
 * Usage: npm run migrate
 *
 * Each migration runs inside a transaction and is tracked in the
 * schema_migrations table so it only ever executes once.
 */
import { pool } from './config/db.js';

const migrations: { name: string; sql: string }[] = [
  {
    name: '001_school_approval_columns',
    sql: `
      ALTER TABLE schools ADD COLUMN IF NOT EXISTS approval_status TEXT NOT NULL DEFAULT 'approved';
      ALTER TABLE schools ALTER COLUMN approval_status SET DEFAULT 'pending';
      ALTER TABLE schools ADD COLUMN IF NOT EXISTS reviewed_by UUID REFERENCES users(id);
      ALTER TABLE schools ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;
      ALTER TABLE schools ADD COLUMN IF NOT EXISTS rejection_reason TEXT;
    `,
  },
  {
    name: '002_one_active_cycle_index',
    sql: `CREATE UNIQUE INDEX IF NOT EXISTS one_active_cycle ON feedback_cycles (is_active) WHERE is_active;`,
  },
  {
    name: '003_notifications_table',
    sql: `
      CREATE TABLE IF NOT EXISTS notifications (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        type TEXT NOT NULL,
        title TEXT NOT NULL,
        message TEXT NOT NULL,
        link_url TEXT,
        is_read BOOLEAN NOT NULL DEFAULT false,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS idx_notifications_user_lookup ON notifications (user_id, is_read, created_at DESC);
    `,
  },
  {
    name: '020_student_id_number',
    sql: `
      ALTER TABLE student_profiles ADD COLUMN IF NOT EXISTS student_id_number TEXT;
      CREATE UNIQUE INDEX IF NOT EXISTS uniq_student_id_per_school
        ON student_profiles (school_id, lower(student_id_number))
        WHERE student_id_number IS NOT NULL;
    `,
  },
  {
    name: '021_questions_followup_na_photo',
    sql: `
      ALTER TABLE questions
        ADD COLUMN IF NOT EXISTS allow_not_applicable BOOLEAN NOT NULL DEFAULT false,
        ADD COLUMN IF NOT EXISTS allows_photo         BOOLEAN NOT NULL DEFAULT false,
        ADD COLUMN IF NOT EXISTS parent_question_id  UUID REFERENCES questions(id),
        ADD COLUMN IF NOT EXISTS show_when           TEXT
          CHECK (show_when IN ('yes','no','not_applicable','rating_low'));

      ALTER TABLE feedback_answers
        ADD COLUMN IF NOT EXISTS is_not_applicable       BOOLEAN NOT NULL DEFAULT false,
        ADD COLUMN IF NOT EXISTS comment_rejection_reason TEXT;

      UPDATE questions SET allow_not_applicable = true WHERE answer_type = 'yes_no';
    `,
  },
  {
    name: '022_feedback_attachments',
    sql: `
      CREATE TABLE IF NOT EXISTS feedback_attachments (
        id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        uploader_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        storage_key      TEXT NOT NULL,
        mime_type        TEXT NOT NULL,
        size_bytes       INT  NOT NULL,
        submission_id    UUID REFERENCES feedback_submissions(id) ON DELETE SET NULL,
        question_id      UUID REFERENCES questions(id)           ON DELETE SET NULL,
        created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS idx_attachments_uploader ON feedback_attachments (uploader_user_id);
      CREATE INDEX IF NOT EXISTS idx_attachments_submission ON feedback_attachments (submission_id, question_id);
    `,
  },
  {
    name: '023_seed_followup_questions',
    sql: `
      DO $$
      DECLARE
        lib_q_id  UUID;
        lab_q_id  UUID;
        safe_q_id UUID;
      BEGIN
        -- Library yes/no
        SELECT id INTO lib_q_id
        FROM questions
        WHERE audience = 'student' AND category = 'library' AND answer_type = 'yes_no'
        LIMIT 1;

        -- Computer lab yes/no
        SELECT id INTO lab_q_id
        FROM questions
        WHERE audience = 'student' AND category = 'computer_lab' AND answer_type = 'yes_no'
        LIMIT 1;

        -- Safety rating
        SELECT id INTO safe_q_id
        FROM questions
        WHERE audience = 'student' AND category = 'safety_infrastructure' AND answer_type = 'rating'
        LIMIT 1;

        -- Follow-up: library answered No
        IF lib_q_id IS NOT NULL THEN
          INSERT INTO questions
            (audience, category, question_text, answer_type, is_required, sort_order,
             parent_question_id, show_when, allows_photo)
          VALUES
            ('student', 'library',
             'What is missing or not working in the library?',
             'text', false, 999,
             lib_q_id, 'no', false)
          ON CONFLICT DO NOTHING;
        END IF;

        -- Follow-up: computer lab answered No
        IF lab_q_id IS NOT NULL THEN
          INSERT INTO questions
            (audience, category, question_text, answer_type, is_required, sort_order,
             parent_question_id, show_when, allows_photo)
          VALUES
            ('student', 'computer_lab',
             'Describe the problem with the computer lab.',
             'text', false, 999,
             lab_q_id, 'no', false)
          ON CONFLICT DO NOTHING;
        END IF;

        -- Follow-up: safety rating low (1 or 2)
        IF safe_q_id IS NOT NULL THEN
          INSERT INTO questions
            (audience, category, question_text, answer_type, is_required, sort_order,
             parent_question_id, show_when, allows_photo)
          VALUES
            ('student', 'safety_infrastructure',
             'Please describe the safety concern.',
             'text', false, 999,
             safe_q_id, 'rating_low', true)
          ON CONFLICT DO NOTHING;
        END IF;

        -- Mark facility-category questions as allows_photo
        UPDATE questions
        SET allows_photo = true
        WHERE facility_category IS NOT NULL AND parent_question_id IS NULL;
      END $$;
    `,
  },
  {
    name: '024_custom_school_facilities',
    sql: `
      ALTER TABLE school_facilities
        ADD COLUMN IF NOT EXISTS custom_name TEXT;
      ALTER TABLE school_facilities
        ALTER COLUMN category DROP NOT NULL;

      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint
          WHERE conname = 'school_facilities_category_custom_name_check'
            AND conrelid = 'school_facilities'::regclass
        ) THEN
          ALTER TABLE school_facilities
            ADD CONSTRAINT school_facilities_category_custom_name_check
            CHECK (
              (category IS NOT NULL AND custom_name IS NULL)
              OR (category IS NULL AND custom_name IS NOT NULL)
            );
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint
          WHERE conname = 'school_facilities_custom_name_check'
            AND conrelid = 'school_facilities'::regclass
        ) THEN
          ALTER TABLE school_facilities
            ADD CONSTRAINT school_facilities_custom_name_check
            CHECK (custom_name IS NULL OR length(btrim(custom_name)) BETWEEN 1 AND 100);
        END IF;
      END $$;

      CREATE UNIQUE INDEX IF NOT EXISTS school_facilities_school_name_key
        ON school_facilities (school_id, lower(btrim(COALESCE(custom_name, category::text))));
    `,
  },
  {
    name: '030_issue_flow_core',
    sql: `
      -- 1) new statuses
      ALTER TABLE safety_reports DROP CONSTRAINT IF EXISTS safety_reports_status_check;
      ALTER TABLE safety_reports ADD CONSTRAINT safety_reports_status_check
        CHECK (status IN ('open','in_review','proof_submitted','reopened','resolved','dismissed'));

      -- 2) routing + 7 day deadline
      ALTER TABLE safety_reports
        ADD COLUMN IF NOT EXISTS routed_to TEXT NOT NULL DEFAULT 'school'
          CHECK (routed_to IN ('school','board')),
        ADD COLUMN IF NOT EXISTS due_at TIMESTAMPTZ;
      UPDATE safety_reports SET due_at = created_at + interval '7 days' WHERE due_at IS NULL;
      UPDATE safety_reports SET routed_to = 'board' WHERE category IN ('safety','bullying');
      ALTER TABLE safety_reports ALTER COLUMN due_at SET DEFAULT (now() + interval '7 days');
      ALTER TABLE safety_reports ALTER COLUMN due_at SET NOT NULL;
      CREATE INDEX IF NOT EXISTS idx_safety_school_status ON safety_reports (school_id, routed_to, status);

      -- 3) history of every action on a report (never stores the student's name)
      CREATE TABLE IF NOT EXISTS safety_report_events (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        report_id UUID NOT NULL REFERENCES safety_reports(id) ON DELETE CASCADE,
        actor_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
        actor_role TEXT NOT NULL CHECK (actor_role IN ('student','parent','school_admin','board_admin')),
        type TEXT NOT NULL CHECK (type IN ('reported','acknowledged','proof_submitted','confirmed_fixed',
          'reopened','board_review','board_resolved','board_dismissed')),
        note TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS idx_safety_events_report ON safety_report_events (report_id, created_at);

      -- 4) proof files (private folder, never public)
      CREATE TABLE IF NOT EXISTS safety_report_attachments (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        report_id UUID NOT NULL REFERENCES safety_reports(id) ON DELETE CASCADE,
        event_id UUID NOT NULL REFERENCES safety_report_events(id) ON DELETE CASCADE,
        storage_key TEXT NOT NULL,
        original_name TEXT NOT NULL,
        mime_type TEXT NOT NULL,
        size_bytes INT NOT NULL,
        uploaded_by UUID REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS idx_safety_attach_report ON safety_report_attachments (report_id);

      -- 5) give old reports a "reported" history entry
      INSERT INTO safety_report_events (report_id, actor_user_id, actor_role, type, created_at)
      SELECT r.id, r.reporter_id, 'student', 'reported', r.created_at
      FROM safety_reports r
      WHERE NOT EXISTS (SELECT 1 FROM safety_report_events e WHERE e.report_id = r.id);
    `,
  },
  {
    name: '031_board_questions_reopened_reports_score_drops',
    sql: `
      -- 1) Student consent to share details with board
      ALTER TABLE safety_reports
        ADD COLUMN IF NOT EXISTS share_details_with_board BOOLEAN NOT NULL DEFAULT false;

      -- 2) Board questions table
      CREATE TABLE IF NOT EXISTS board_questions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
        trigger TEXT NOT NULL CHECK (trigger IN ('report', 'score_drop', 'general')),
        report_id UUID REFERENCES safety_reports(id) ON DELETE SET NULL,
        cycle_id UUID REFERENCES feedback_cycles(id) ON DELETE SET NULL,
        asked_by UUID NOT NULL REFERENCES users(id),
        question TEXT NOT NULL CHECK (length(btrim(question)) BETWEEN 10 AND 500),
        due_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '3 days'),
        answer TEXT CHECK (answer IS NULL OR length(btrim(answer)) BETWEEN 10 AND 800),
        answered_by UUID REFERENCES users(id),
        answered_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT board_questions_report_check
          CHECK ((trigger = 'report' AND report_id IS NOT NULL) OR trigger <> 'report'),
        CONSTRAINT board_questions_score_drop_check
          CHECK ((trigger = 'score_drop' AND cycle_id IS NOT NULL AND school_id IS NOT NULL) OR trigger <> 'score_drop')
      );

      CREATE INDEX IF NOT EXISTS idx_board_questions_school ON board_questions (school_id);
      CREATE INDEX IF NOT EXISTS idx_board_questions_report ON board_questions (report_id);
      CREATE INDEX IF NOT EXISTS idx_board_questions_cycle ON board_questions (school_id, cycle_id);

      -- One unanswered question per report; one unanswered score_drop per (school, cycle).
      -- general questions have no uniqueness limit.
      CREATE UNIQUE INDEX IF NOT EXISTS idx_board_questions_unanswered_report
        ON board_questions (report_id)
        WHERE answer IS NULL AND report_id IS NOT NULL AND trigger = 'report';

      CREATE UNIQUE INDEX IF NOT EXISTS idx_board_questions_unanswered_score_drop
        ON board_questions (school_id, cycle_id)
        WHERE answer IS NULL AND trigger = 'score_drop' AND cycle_id IS NOT NULL;
    `,
  },
  {
    name: '032_board_questions_general_trigger',
    sql: `
      -- Widen trigger check if 031 already created the table without 'general'.
      ALTER TABLE board_questions DROP CONSTRAINT IF EXISTS board_questions_trigger_check;
      ALTER TABLE board_questions
        ADD CONSTRAINT board_questions_trigger_check
        CHECK (trigger IN ('report', 'score_drop', 'general'));

      ALTER TABLE board_questions DROP CONSTRAINT IF EXISTS board_questions_report_check;
      ALTER TABLE board_questions
        ADD CONSTRAINT board_questions_report_check
        CHECK ((trigger = 'report' AND report_id IS NOT NULL) OR trigger <> 'report');

      ALTER TABLE board_questions DROP CONSTRAINT IF EXISTS board_questions_score_drop_check;
      ALTER TABLE board_questions
        ADD CONSTRAINT board_questions_score_drop_check
        CHECK ((trigger = 'score_drop' AND cycle_id IS NOT NULL) OR trigger <> 'score_drop');

      DROP INDEX IF EXISTS idx_board_questions_unanswered_general;
      DROP INDEX IF EXISTS idx_board_questions_unanswered_cycle;
      DROP INDEX IF EXISTS idx_board_questions_unanswered_report;

      CREATE UNIQUE INDEX IF NOT EXISTS idx_board_questions_unanswered_report
        ON board_questions (report_id)
        WHERE answer IS NULL AND report_id IS NOT NULL AND trigger = 'report';

      CREATE UNIQUE INDEX IF NOT EXISTS idx_board_questions_unanswered_score_drop
        ON board_questions (school_id, cycle_id)
        WHERE answer IS NULL AND trigger = 'score_drop' AND cycle_id IS NOT NULL;
    `,
  },
];

async function run() {
  const client = await pool.connect();
  try {
    // Create the tracking table if it does not exist yet.
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        name TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `);

    const applied = await client.query<{ name: string }>('SELECT name FROM schema_migrations');
    const appliedSet = new Set(applied.rows.map((r) => r.name));

    for (const migration of migrations) {
      if (appliedSet.has(migration.name)) {
        console.log(`  skip  ${migration.name}`);
        continue;
      }

      await client.query('BEGIN');
      try {
        await client.query(migration.sql);
        await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [migration.name]);
        await client.query('COMMIT');
        console.log(`  apply ${migration.name}`);
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      }
    }

    console.log('Migrations complete.');
  } finally {
    client.release();
    await pool.end();
  }
}

run().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
