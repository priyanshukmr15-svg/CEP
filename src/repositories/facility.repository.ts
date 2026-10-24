import { pool } from '../config/db.js';

export type FacilityRow = {
  id: string;
  category: string | null;
  custom_name: string | null;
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
     RETURNING id, category, custom_name, status, description, is_public, claimed_on`,
    [input.schoolId, input.category, input.status, input.description, input.isPublic],
  );
  const row = result.rows[0];
  if (!row) throw new Error('Upsert returned no row');
  return row;
}

type CustomFacilityInput = {
  schoolId: string;
  name: string;
  description: string | null;
  status: string;
  isPublic: boolean;
};

export async function createCustomFacility(input: CustomFacilityInput): Promise<FacilityRow> {
  const result = await pool.query<FacilityRow>(
    `INSERT INTO school_facilities
       (school_id, category, custom_name, status, description, is_public)
     VALUES ($1, NULL, $2, $3, $4, $5)
     RETURNING id, category, custom_name, status, description, is_public, claimed_on`,
    [input.schoolId, input.name, input.status, input.description, input.isPublic],
  );
  const row = result.rows[0];
  if (!row) throw new Error('Insert returned no row');
  return row;
}

type CustomFacilityUpdate = {
  schoolId: string;
  facilityId: string;
  name: string | undefined;
  description: string | null | undefined;
  status: string | undefined;
  isPublic: boolean | undefined;
};

export async function updateCustomFacility(input: CustomFacilityUpdate): Promise<FacilityRow | null> {
  const result = await pool.query<FacilityRow>(
    `UPDATE school_facilities
     SET custom_name = COALESCE($3, custom_name),
         description = CASE WHEN $4::boolean THEN $5::text ELSE description END,
         status = COALESCE($6, status),
         is_public = COALESCE($7, is_public),
         updated_at = now()
     WHERE id = $1 AND school_id = $2 AND custom_name IS NOT NULL
     RETURNING id, category, custom_name, status, description, is_public, claimed_on`,
    [
      input.facilityId,
      input.schoolId,
      input.name ?? null,
      input.description !== undefined,
      input.description ?? null,
      input.status ?? null,
      input.isPublic ?? null,
    ],
  );
  return result.rows[0] ?? null;
}

export async function deleteCustomFacility(schoolId: string, facilityId: string): Promise<boolean> {
  const result = await pool.query(
    `DELETE FROM school_facilities
     WHERE id = $1 AND school_id = $2 AND custom_name IS NOT NULL`,
    [facilityId, schoolId],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function listFacilities(schoolId: string): Promise<FacilityRow[]> {
  const result = await pool.query<FacilityRow>(
    `SELECT id, category, custom_name, status, description, is_public, claimed_on
     FROM school_facilities
     WHERE school_id = $1
     ORDER BY category NULLS LAST, custom_name`,
    [schoolId],
  );
  return result.rows;
}