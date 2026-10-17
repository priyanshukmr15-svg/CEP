import { pool } from '../config/db.js';

export type EvidenceRow = {
  category: string;
  file_type: string;
  url: string;
  original_name: string | null;
};

type NewEvidence = {
  schoolId: string;
  category: string;
  uploadedBy: string;
  fileType: string;
  url: string;
  name: string | null;
};

// Evidence is attached to an existing claim. Returns null if the school has not
// claimed this facility yet.
export async function addEvidence(input: NewEvidence): Promise<string | null> {
  const result = await pool.query<{ id: string }>(
    `INSERT INTO evidence_files (school_id, facility_id, uploaded_by, file_type, storage_key, original_name)
     SELECT $1::uuid, f.id, $3::uuid, $4::text, $5::text, $6::text
     FROM school_facilities f
     WHERE f.school_id = $1::uuid AND f.category = $2::text
     RETURNING id`,
    [input.schoolId, input.category, input.uploadedBy, input.fileType, input.url, input.name],
  );
  return result.rows[0]?.id ?? null;
}

export async function listEvidence(schoolId: string): Promise<EvidenceRow[]> {
  const result = await pool.query<EvidenceRow>(
    `SELECT f.category, e.file_type, e.storage_key AS url, e.original_name
     FROM evidence_files e
     JOIN school_facilities f ON f.id = e.facility_id
     WHERE e.school_id = $1
     ORDER BY e.created_at DESC`,
    [schoolId],
  );
  return result.rows;
}