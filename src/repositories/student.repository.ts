import type { PoolClient } from 'pg';
import { pool } from '../config/db.js';

export type StudentProfileRow = {
  user_id: string;
  school_id: string;
  class_level: number;
  section: string;
  academic_year: string;
  date_of_birth: string;
  student_id_number: string;
  guardian_name: string;
  photo_url: string | null;
  id_card_url: string | null;
  approval_status: string;
  rejection_reason: string | null;
  created_at: Date;
};

export type StudentProfileWithSchool = StudentProfileRow & { school_name: string };

export type NewStudentProfile = {
  userId: string;
  schoolId: string;
  classLevel: number;
  section: string;
  academicYear: string;
  dateOfBirth: string;
  studentIdNumber: string;
  guardianName: string;
  photoUrl: string | null;
  idCardUrl: string | null;
};

export type StudentFileUrls = {
  photoUrl?: string | null | undefined;
  idCardUrl?: string | null | undefined;
};

/**
 * Inserts a profile only when the school exists, is approved, and offers
 * the chosen class. Returns null if those conditions aren't met.
 */
export async function createProfile(
  input: NewStudentProfile,
  client?: PoolClient,
): Promise<StudentProfileRow | null> {
  const db = client ?? pool;
  const result = await db.query<StudentProfileRow>(
    `INSERT INTO student_profiles
       (user_id, school_id, class_level, section, academic_year,
        date_of_birth, student_id_number, guardian_name, photo_url, id_card_url)
     SELECT $1::uuid, s.id, $3::smallint, $4::text, $5::text,
            $6::date, $7::text, $8::text, $9::text, $10::text
     FROM schools s
     WHERE s.id = $2::uuid
       AND s.approval_status = 'approved'
       AND $3::smallint BETWEEN s.class_from AND s.class_to
     RETURNING user_id, school_id, class_level, section, academic_year,
               date_of_birth::text, student_id_number, guardian_name,
               photo_url, id_card_url,
               approval_status, rejection_reason, created_at`,
    [
      input.userId,
      input.schoolId,
      input.classLevel,
      input.section,
      input.academicYear,
      input.dateOfBirth,
      input.studentIdNumber,
      input.guardianName,
      input.photoUrl,
      input.idCardUrl,
    ],
  );
  return result.rows[0] ?? null;
}

export async function findProfileByUserId(
  userId: string,
): Promise<StudentProfileWithSchool | null> {
  const result = await pool.query<StudentProfileWithSchool>(
    `SELECT sp.user_id, sp.school_id, sp.class_level, sp.section,
            sp.academic_year, sp.date_of_birth::text,
            sp.student_id_number, sp.guardian_name,
            sp.photo_url, sp.id_card_url,
            sp.approval_status, sp.rejection_reason, sp.created_at,
            s.name AS school_name
     FROM student_profiles sp
     JOIN schools s ON s.id = sp.school_id
     WHERE sp.user_id = $1`,
    [userId],
  );
  return result.rows[0] ?? null;
}

/**
 * Saves photo_url and/or id_card_url for an existing student profile.
 * Only updates whichever fields are provided (not undefined).
 */
export async function updateFileUrls(
  userId: string,
  files: StudentFileUrls,
): Promise<void> {
  const updates: string[] = [];
  const values: unknown[] = [];
  let idx = 1;

  if (files.photoUrl !== undefined) {
    updates.push(`photo_url = $${idx++}`);
    values.push(files.photoUrl);
  }
  if (files.idCardUrl !== undefined) {
    updates.push(`id_card_url = $${idx++}`);
    values.push(files.idCardUrl);
  }
  if (updates.length === 0) return;

  values.push(userId);
  await pool.query(
    `UPDATE student_profiles SET ${updates.join(', ')} WHERE user_id = $${idx}`,
    values,
  );
}
