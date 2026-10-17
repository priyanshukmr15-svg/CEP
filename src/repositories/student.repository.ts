import { pool } from '../config/db.js';

export type StudentProfileRow = {
  user_id: string;
  school_id: string;
  class_level: number;
  academic_year: string;
  approval_status: string;
  rejection_reason: string | null;
  created_at: Date;
};

export type StudentProfileWithSchool = StudentProfileRow & { school_name: string };

type NewStudentProfile = {
  userId: string;
  schoolId: string;
  classLevel: number;
  academicYear: string;
};

// Inserts only if the school exists, is approved, AND offers this class. Returns null otherwise.
export async function createProfile(input: NewStudentProfile): Promise<StudentProfileRow | null> {
  const result = await pool.query<StudentProfileRow>(
    `INSERT INTO student_profiles (user_id, school_id, class_level, academic_year)
     SELECT $1::uuid, s.id, $3::smallint, $4::text
     FROM schools s
     WHERE s.id = $2::uuid
       AND s.approval_status = 'approved'
       AND $3::smallint BETWEEN s.class_from AND s.class_to
     RETURNING user_id, school_id, class_level, academic_year,
               approval_status, rejection_reason, created_at`,
    [input.userId, input.schoolId, input.classLevel, input.academicYear],
  );
  return result.rows[0] ?? null;
}

export async function findProfileByUserId(userId: string): Promise<StudentProfileWithSchool | null> {
  const result = await pool.query<StudentProfileWithSchool>(
    `SELECT sp.user_id, sp.school_id, sp.class_level, sp.academic_year,
            sp.approval_status, sp.rejection_reason, sp.created_at,
            s.name AS school_name
     FROM student_profiles sp
     JOIN schools s ON s.id = sp.school_id
     WHERE sp.user_id = $1`,
    [userId],
  );
  return result.rows[0] ?? null;
}