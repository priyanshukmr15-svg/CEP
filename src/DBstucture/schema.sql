-- =====================================================
-- SchoolVerify database schema
-- =====================================================

-- Reusable types ---------------------------------------
CREATE DOMAIN facility_category AS TEXT CHECK (VALUE IN (
  'playground', 'library', 'computer_lab', 'science_lab', 'drinking_water',
  'toilets', 'internet_wifi', 'smart_classrooms', 'ramps_accessibility',
  'cwsn_toilets', 'sports_equipment', 'safety_infrastructure'
));

CREATE DOMAIN score AS NUMERIC(5,2) CHECK (VALUE BETWEEN 0 AND 100);

-- 1. BOARDS, USERS, SCHOOLS ----------------------------
CREATE TABLE boards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  full_name TEXT
);

INSERT INTO boards (name, full_name) VALUES
  ('CBSE', 'Central Board of Secondary Education'),
  ('ICSE', 'Council for the Indian School Certificate Examinations');

CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name TEXT NOT NULL,
  email TEXT UNIQUE,
  phone TEXT UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN
    ('student', 'parent', 'school_admin', 'board_admin', 'verifier', 'platform_admin')),
  is_verified BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (email IS NOT NULL OR phone IS NOT NULL)
);

CREATE TABLE schools (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  udise_code TEXT NOT NULL UNIQUE,
  board_id UUID NOT NULL REFERENCES boards(id),
  school_type TEXT NOT NULL CHECK (school_type IN
    ('government', 'private', 'aided', 'municipal')),
  address TEXT,
  city TEXT NOT NULL,
  district TEXT NOT NULL,
  state TEXT NOT NULL,
  class_from SMALLINT NOT NULL CHECK (class_from BETWEEN 1 AND 12),
  class_to SMALLINT NOT NULL CHECK (class_to BETWEEN 1 AND 12),
  logo_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (class_from <= class_to)
);

CREATE TABLE school_admins (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE
);

CREATE TABLE board_admins (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  board_id UUID NOT NULL REFERENCES boards(id) ON DELETE CASCADE
);

CREATE TABLE student_profiles (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  school_id UUID NOT NULL REFERENCES schools(id),
  class_level SMALLINT NOT NULL CHECK (class_level BETWEEN 7 AND 12),
  section TEXT NOT NULL CHECK (section IN ('A','B','C','D','E')),
  academic_year TEXT NOT NULL,
  date_of_birth DATE NOT NULL,
  student_id_number TEXT NOT NULL,
  guardian_name TEXT NOT NULL,
  photo_url TEXT,
  id_card_url TEXT,
  approval_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (approval_status IN ('pending', 'approved', 'rejected')),
  reviewed_by UUID REFERENCES users(id),
  reviewed_at TIMESTAMPTZ,
  rejection_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE children (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  relationship TEXT NOT NULL,
  class_level SMALLINT NOT NULL CHECK (class_level BETWEEN 1 AND 6),
  school_id UUID NOT NULL REFERENCES schools(id),
  academic_year TEXT NOT NULL,
  photo_url TEXT,
  approval_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (approval_status IN ('pending', 'approved', 'rejected')),
  reviewed_by UUID REFERENCES users(id),
  reviewed_at TIMESTAMPTZ,
  rejection_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. LOGIN SUPPORT -------------------------------------
CREATE TABLE otp_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL,
  purpose TEXT NOT NULL CHECK (purpose IN ('verify_account', 'login', 'reset_password')),
  attempts SMALLINT NOT NULL DEFAULT 0,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE refresh_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. SCHOOL FACILITY CLAIMS AND UPGRADES ---------------
CREATE TABLE school_facilities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  category facility_category,
  custom_name TEXT,
  status TEXT NOT NULL CHECK (status IN ('available', 'not_available', 'under_repair')),
  description TEXT,
  is_public BOOLEAN NOT NULL DEFAULT true,
  claimed_on DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (school_id, category),
  CHECK (
    (category IS NOT NULL AND custom_name IS NULL)
    OR (category IS NULL AND custom_name IS NOT NULL)
  ),
  CHECK (custom_name IS NULL OR length(btrim(custom_name)) BETWEEN 1 AND 100)
);

CREATE UNIQUE INDEX school_facilities_school_name_key
  ON school_facilities (school_id, lower(btrim(COALESCE(custom_name, category::text))));

CREATE TABLE school_upgrades (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category facility_category NOT NULL,
  description TEXT,
  expected_completion DATE,
  actual_completion DATE,
  status TEXT NOT NULL DEFAULT 'claimed'
    CHECK (status IN ('claimed', 'in_progress', 'completed', 'verified', 'rejected')),
  verified_by UUID REFERENCES users(id),
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE evidence_files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  facility_id UUID REFERENCES school_facilities(id) ON DELETE CASCADE,
  upgrade_id UUID REFERENCES school_upgrades(id) ON DELETE CASCADE,
  uploaded_by UUID NOT NULL REFERENCES users(id),
  file_type TEXT NOT NULL CHECK (file_type IN
    ('photo', 'document', 'timetable', 'invoice', 'certificate')),
  storage_key TEXT NOT NULL,
  original_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(facility_id, upgrade_id) = 1)
);

-- 4. TERMS, QUESTIONS, FEEDBACK ------------------------
CREATE TABLE feedback_cycles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  academic_year TEXT NOT NULL,
  term_number SMALLINT NOT NULL CHECK (term_number BETWEEN 1 AND 4),
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT false,
  UNIQUE (academic_year, term_number),
  CHECK (start_date <= end_date)
);

CREATE UNIQUE INDEX one_active_cycle ON feedback_cycles (is_active) WHERE is_active;

CREATE TABLE questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  audience TEXT NOT NULL CHECK (audience IN ('student', 'parent')),
  category TEXT NOT NULL,
  question_text TEXT NOT NULL,
  answer_type TEXT NOT NULL CHECK (answer_type IN
    ('rating', 'yes_no', 'number', 'choice', 'text')),
  options JSONB,
  score_category TEXT CHECK (score_category IN
    ('basic_facilities', 'sports', 'learning_resources', 'safety', 'inclusion')),
  facility_category facility_category,
  is_required BOOLEAN NOT NULL DEFAULT true,
  sort_order INT NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE feedback_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cycle_id UUID NOT NULL REFERENCES feedback_cycles(id),
  school_id UUID NOT NULL REFERENCES schools(id),
  audience TEXT NOT NULL CHECK (audience IN ('student', 'parent')),
  submitted_by UUID NOT NULL REFERENCES users(id),
  child_id UUID REFERENCES children(id),
  status TEXT NOT NULL DEFAULT 'submitted'
    CHECK (status IN ('submitted', 'flagged', 'removed')),
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (
    (audience = 'student' AND child_id IS NULL) OR
    (audience = 'parent' AND child_id IS NOT NULL)
  )
);

CREATE UNIQUE INDEX one_student_feedback
  ON feedback_submissions (cycle_id, school_id, submitted_by)
  WHERE audience = 'student';

CREATE UNIQUE INDEX one_parent_feedback
  ON feedback_submissions (cycle_id, school_id, submitted_by, child_id)
  WHERE audience = 'parent';

CREATE TABLE feedback_answers (
  submission_id UUID NOT NULL REFERENCES feedback_submissions(id) ON DELETE CASCADE,
  question_id UUID NOT NULL REFERENCES questions(id),
  answer_number NUMERIC,
  answer_bool BOOLEAN,
  answer_text TEXT,
  moderation_status TEXT NOT NULL DEFAULT 'not_needed'
    CHECK (moderation_status IN ('not_needed', 'pending', 'approved', 'rejected')),
  PRIMARY KEY (submission_id, question_id)
);

CREATE TABLE safety_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id UUID NOT NULL REFERENCES users(id),
  school_id UUID NOT NULL REFERENCES schools(id),
  category TEXT NOT NULL CHECK (category IN ('safety', 'bullying', 'facility', 'other')),
  description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'in_review', 'resolved', 'dismissed')),
  resolved_by UUID REFERENCES users(id),
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. VERIFICATION AND SCORES ---------------------------
CREATE TABLE claim_verifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cycle_id UUID NOT NULL REFERENCES feedback_cycles(id),
  school_id UUID NOT NULL REFERENCES schools(id),
  facility_id UUID REFERENCES school_facilities(id) ON DELETE CASCADE,
  upgrade_id UUID REFERENCES school_upgrades(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN
    ('verified', 'partially_verified', 'needs_review', 'rejected')),
  support_percent score,
  response_count INT NOT NULL DEFAULT 0,
  reviewer_id UUID REFERENCES users(id),
  reviewer_notes TEXT,
  computed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (cycle_id, facility_id),
  UNIQUE (cycle_id, upgrade_id),
  CHECK (num_nonnulls(facility_id, upgrade_id) = 1)
);

CREATE TABLE school_scores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  cycle_id UUID NOT NULL REFERENCES feedback_cycles(id),
  basic_facilities score,
  sports score,
  learning_resources score,
  safety score,
  inclusion score,
  claim_accuracy score,
  overall score,
  verified_responses INT NOT NULL DEFAULT 0,
  confidence TEXT NOT NULL CHECK (confidence IN ('high', 'medium', 'low', 'no_score')),
  computed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (school_id, cycle_id)
);

-- 6. AUDIT LOG -----------------------------------------
CREATE TABLE audit_logs (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id UUID REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity_type TEXT,
  entity_id UUID,
  details JSONB,
  ip_address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 7. INDEXES (make common lookups fast) ----------------
CREATE INDEX idx_schools_board ON schools (board_id);
CREATE INDEX idx_schools_location ON schools (state, district, city);
CREATE INDEX idx_student_profiles_school ON student_profiles (school_id, approval_status);
CREATE INDEX idx_children_parent ON children (parent_id);
CREATE INDEX idx_children_school ON children (school_id, approval_status);
CREATE INDEX idx_upgrades_school ON school_upgrades (school_id);
CREATE INDEX idx_submissions_school_cycle ON feedback_submissions (school_id, cycle_id);
CREATE INDEX idx_answers_question ON feedback_answers (question_id);
CREATE INDEX idx_otp_user ON otp_codes (user_id);
CREATE INDEX idx_refresh_user ON refresh_tokens (user_id);
CREATE INDEX idx_safety_school ON safety_reports (school_id, status);
CREATE INDEX idx_audit_actor ON audit_logs (actor_id, created_at);