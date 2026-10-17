import { pool } from '../config/db.js';

export type FacilityRow = {
  category: string;
  status: string;
  description: string | null;
  is_public: boolean;
  claimed_on: Date;
};

type FacilityInput = {
  schoolId: string;
  category: string;
  status: string;
  description: string | null;
  isPublic: boolean;
};

export async function findSchoolIdForAdmin(userId: string): Promise<string | null> {
  const result = await pool.query<{ school_id: string }>(
    'SELECT school_id FROM school_admins WHERE user_id = $1',
    [userId],
  );
  return result.rows[0]?.school_id ?? null;
}

// One claim per school per category: claiming again updates the existing claim.
export async function upsertFacility(input: FacilityInput): Promise<FacilityRow> {
  const result = await pool.query<FacilityRow>(
    `INSERT INTO school_facilities (school_id, category, status, description, is_public)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (school_id, category)
     DO UPDATE SET status = EXCLUDED.status,
                   description = EXCLUDED.description,
                   is_public = EXCLUDED.is_public,
                   claimed_on = CURRENT_DATE
     RETURNING category, status, description, is_public, claimed_on`,
    [input.schoolId, input.category, input.status, input.description, input.isPublic],
  );
  const row = result.rows[0];
  if (!row) throw new Error('Upsert returned no row');
  return row;
}

export async function listFacilities(schoolId: string): Promise<FacilityRow[]> {
  const result = await pool.query<FacilityRow>(
    `SELECT category, status, description, is_public, claimed_on
     FROM school_facilities
     WHERE school_id = $1
     ORDER BY category`,
    [schoolId],
  );
  return result.rows;
}