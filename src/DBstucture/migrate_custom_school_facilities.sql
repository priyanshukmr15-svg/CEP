-- Add custom school facility support without modifying or removing existing claims.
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
