-- Migration: extend student_profiles for full registration details
-- Run this once against your live database.

ALTER TABLE student_profiles
  ADD COLUMN IF NOT EXISTS section          TEXT CHECK (section IN ('A','B','C','D','E')),
  ADD COLUMN IF NOT EXISTS date_of_birth    DATE,
  ADD COLUMN IF NOT EXISTS guardian_name    TEXT,
  ADD COLUMN IF NOT EXISTS id_card_url      TEXT;

-- student_id_number already exists in the live DB.
-- Backfill existing rows with unique placeholders so the unique constraint is satisfied.
UPDATE student_profiles
SET section = 'A'
WHERE section IS NULL;

UPDATE student_profiles
SET date_of_birth = '2000-01-01'
WHERE date_of_birth IS NULL;

UPDATE student_profiles
SET guardian_name = 'Unknown'
WHERE guardian_name IS NULL;

-- Use user_id as the placeholder to guarantee uniqueness per row.
UPDATE student_profiles
SET student_id_number = 'PENDING-' || user_id::text
WHERE student_id_number IS NULL OR student_id_number = 'UNKNOWN';

-- Now enforce NOT NULL on the new required columns.
ALTER TABLE student_profiles
  ALTER COLUMN section          SET NOT NULL,
  ALTER COLUMN date_of_birth    SET NOT NULL,
  ALTER COLUMN guardian_name    SET NOT NULL,
  ALTER COLUMN student_id_number SET NOT NULL;

-- Add the CHECK constraint on section (skip if already exists).
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'student_profiles_section_check'
  ) THEN
    ALTER TABLE student_profiles
      ADD CONSTRAINT student_profiles_section_check
        CHECK (section IN ('A','B','C','D','E'));
  END IF;
END $$;
