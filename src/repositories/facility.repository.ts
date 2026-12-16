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

export type FacilityEvidenceFileRow = {
  id: string;
  claim_id: string;
  original_name: string;
  stored_name: string;
  mime_type: string;
  size_bytes: number;
};

export type EvidenceFileAccessRow = {
  id: string;
  stored_name: string;
  original_name: string;
  mime_type: string;
  school_id: string;
  is_public: boolean;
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

export async function findBySchoolAndCategory(
  schoolId: string,
  category: string,
): Promise<FacilityRow | null> {
  const result = await pool.query<FacilityRow>(
    `SELECT id, category, custom_name, status, description, is_public, claimed_on
     FROM school_facilities
     WHERE school_id = $1 AND category = $2`,
    [schoolId, category],
  );
  return result.rows[0] ?? null;
}

export async function findClaimByIdAndSchool(
  claimId: string,
  schoolId: string,
): Promise<FacilityRow | null> {
  const result = await pool.query<FacilityRow>(
    `SELECT id, category, custom_name, status, description, is_public, claimed_on
     FROM school_facilities
     WHERE id = $1 AND school_id = $2`,
    [claimId, schoolId],
  );
  return result.rows[0] ?? null;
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

export async function listPublicCategoryFacilities(schoolId: string): Promise<FacilityRow[]> {
  const result = await pool.query<FacilityRow>(
    `SELECT id, category, custom_name, status, description, is_public, claimed_on
     FROM school_facilities
     WHERE school_id = $1 AND is_public = true AND category IS NOT NULL
     ORDER BY category`,
    [schoolId],
  );
  return result.rows;
}

export async function countEvidenceFiles(claimId: string): Promise<number> {
  const result = await pool.query<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM facility_evidence_files WHERE claim_id = $1`,
    [claimId],
  );
  return parseInt(result.rows[0]?.count ?? '0', 10);
}

export async function listEvidenceFilesForSchool(schoolId: string): Promise<FacilityEvidenceFileRow[]> {
  const result = await pool.query<FacilityEvidenceFileRow>(
    `SELECT id, claim_id, original_name, stored_name, mime_type, size_bytes
     FROM facility_evidence_files
     WHERE school_id = $1
     ORDER BY created_at`,
    [schoolId],
  );
  return result.rows;
}

export async function listEvidenceFilesForClaim(claimId: string): Promise<FacilityEvidenceFileRow[]> {
  const result = await pool.query<FacilityEvidenceFileRow>(
    `SELECT id, claim_id, original_name, stored_name, mime_type, size_bytes
     FROM facility_evidence_files
     WHERE claim_id = $1
     ORDER BY created_at`,
    [claimId],
  );
  return result.rows;
}

export async function createEvidenceFiles(input: {
  claimId: string;
  schoolId: string;
  uploadedBy: string;
  files: { originalName: string; storedName: string; mimeType: string; sizeBytes: number }[];
}): Promise<FacilityEvidenceFileRow[]> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const created: FacilityEvidenceFileRow[] = [];
    for (const file of input.files) {
      const result = await client.query<FacilityEvidenceFileRow>(
        `INSERT INTO facility_evidence_files
           (claim_id, school_id, original_name, stored_name, mime_type, size_bytes, uploaded_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING id, claim_id, original_name, stored_name, mime_type, size_bytes`,
        [
          input.claimId,
          input.schoolId,
          file.originalName,
          file.storedName,
          file.mimeType,
          file.sizeBytes,
          input.uploadedBy,
        ],
      );
      const row = result.rows[0];
      if (!row) throw new Error('Insert returned no row');
      created.push(row);
    }
    await client.query('COMMIT');
    return created;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function deleteEvidenceFile(
  fileId: string,
  schoolId: string,
): Promise<{ stored_name: string } | null> {
  const result = await pool.query<{ stored_name: string }>(
    `DELETE FROM facility_evidence_files
     WHERE id = $1 AND school_id = $2
     RETURNING stored_name`,
    [fileId, schoolId],
  );
  return result.rows[0] ?? null;
}

export async function findEvidenceFileAccess(fileId: string): Promise<EvidenceFileAccessRow | null> {
  const result = await pool.query<EvidenceFileAccessRow>(
    `SELECT e.id, e.stored_name, e.original_name, e.mime_type, e.school_id, f.is_public
     FROM facility_evidence_files e
     JOIN school_facilities f ON f.id = e.claim_id
     WHERE e.id = $1`,
    [fileId],
  );
  return result.rows[0] ?? null;
}
