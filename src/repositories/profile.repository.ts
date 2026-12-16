import { pool } from '../config/db.js';

export type PublicFacility = {
  id: string;
  category: string | null;
  custom_name: string | null;
  status: string;
  description: string | null;
};
export type PublicEvidence = {
  facility_id: string;
  file_type: string;
  url: string;
  original_name: string | null;
};
export type PublicEvidenceFile = {
  id: string;
  claim_id: string;
  original_name: string;
  mime_type: string;
  size_bytes: number;
};

export async function isApproved(schoolId: string): Promise<boolean> {
  const result = await pool.query(
    "SELECT 1 FROM schools WHERE id = $1 AND approval_status = 'approved'",
    [schoolId],
  );
  return (result.rowCount ?? 0) > 0;
}

// Only facilities the school marked as public.
export async function listPublicFacilities(schoolId: string): Promise<PublicFacility[]> {
  const result = await pool.query<PublicFacility>(
    `SELECT id, category, custom_name, status, description
     FROM school_facilities
     WHERE school_id = $1 AND is_public = true
     ORDER BY category NULLS LAST, custom_name`,
    [schoolId],
  );
  return result.rows;
}

export async function listPublicEvidence(schoolId: string): Promise<PublicEvidence[]> {
  const result = await pool.query<PublicEvidence>(
    `SELECT f.id AS facility_id, e.file_type, e.storage_key AS url, e.original_name
     FROM evidence_files e
     JOIN school_facilities f ON f.id = e.facility_id
     WHERE e.school_id = $1 AND f.is_public = true
     ORDER BY e.created_at`,
    [schoolId],
  );
  return result.rows;
}

export async function listPublicEvidenceFiles(schoolId: string): Promise<PublicEvidenceFile[]> {
  const result = await pool.query<PublicEvidenceFile>(
    `SELECT e.id, e.claim_id, e.original_name, e.mime_type, e.size_bytes
     FROM facility_evidence_files e
     JOIN school_facilities f ON f.id = e.claim_id
     WHERE e.school_id = $1 AND f.is_public = true
     ORDER BY e.created_at`,
    [schoolId],
  );
  return result.rows;
}
