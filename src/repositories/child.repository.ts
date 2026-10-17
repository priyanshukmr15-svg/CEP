import { pool } from '../config/db.js';

export type ChildRow = {
  id: string;
  full_name: string;
  relationship: string;
  class_level: number;
  school_id: string;
  academic_year: string;
  approval_status: string;
  created_at: Date;
};

export type ChildWithSchool = {
  id: string;
  full_name: string;
  relationship: string;
  class_level: number;
  academic_year: string;
  approval_status: string;
  rejection_reason: string | null;
  created_at: Date;
  school_name: string;
};

type NewChild = {
  parentId: string;
  fullName: string;
  relationship: string;
  schoolId: string;
  classLevel: number;
  academicYear: string;
};

// Inserts only if the school exists, is approved, AND offers this class. Returns null otherwise.
export async function createChild(input: NewChild): Promise<ChildRow | null> {
  const result = await pool.query<ChildRow>(
    `INSERT INTO children (parent_id, full_name, relationship, class_level, school_id, academic_year)
     SELECT $1::uuid, $2::text, $3::text, $4::smallint, s.id, $6::text
     FROM schools s
     WHERE s.id = $5::uuid
       AND s.approval_status = 'approved'
       AND $4::smallint BETWEEN s.class_from AND s.class_to
     RETURNING id, full_name, relationship, class_level, school_id,
               academic_year, approval_status, created_at`,
    [
      input.parentId,
      input.fullName,
      input.relationship,
      input.classLevel,
      input.schoolId,
      input.academicYear,
    ],
  );
  return result.rows[0] ?? null;
}

export async function listByParent(parentId: string): Promise<ChildWithSchool[]> {
  const result = await pool.query<ChildWithSchool>(
    `SELECT c.id, c.full_name, c.relationship, c.class_level, c.academic_year,
            c.approval_status, c.rejection_reason, c.created_at,
            s.name AS school_name
     FROM children c
     JOIN schools s ON s.id = c.school_id
     WHERE c.parent_id = $1
     ORDER BY c.created_at`,
    [parentId],
  );
  return result.rows;
}