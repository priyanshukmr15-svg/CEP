import { pool } from '../config/db.js';
import type { UserRow } from './user.repository.js';

export type SchoolRow = {
  id: string;
  name: string;
  udise_code: string;
  board_id: string;
  school_type: string;
  address: string | null;
  city: string;
  district: string;
  state: string;
  class_from: number;
  class_to: number;
  approval_status: string;
};

export type PublicSchoolRow = {
  id: string;
  name: string;
  board_name: string;
  school_type: string;
  city: string;
  district: string;
  state: string;
  class_from: number;
  class_to: number;
};

type NewAdmin = { fullName: string; email: string; passwordHash: string };

type NewSchool = {
  name: string;
  udiseCode: string;
  boardId: string;
  schoolType: string;
  address: string | null;
  city: string;
  district: string;
  state: string;
  classFrom: number;
  classTo: number;
};

// Creates the admin user, the school, and the link between them, all or nothing.
// The new school starts as "pending" until a board admin approves it.
export async function createSchoolWithAdmin(admin: NewAdmin, school: NewSchool) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const userResult = await client.query<UserRow>(
      `INSERT INTO users (full_name, email, password_hash, role)
       VALUES ($1, $2, $3, 'school_admin')
       RETURNING *`,
      [admin.fullName, admin.email, admin.passwordHash],
    );

    const schoolResult = await client.query<SchoolRow>(
      `INSERT INTO schools
         (name, udise_code, board_id, school_type, address, city, district, state, class_from, class_to)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING *`,
      [
        school.name,
        school.udiseCode,
        school.boardId,
        school.schoolType,
        school.address,
        school.city,
        school.district,
        school.state,
        school.classFrom,
        school.classTo,
      ],
    );

    const user = userResult.rows[0];
    const newSchool = schoolResult.rows[0];
    if (!user || !newSchool) throw new Error('Insert returned no row');

    await client.query('INSERT INTO school_admins (user_id, school_id) VALUES ($1, $2)', [
      user.id,
      newSchool.id,
    ]);

    await client.query('COMMIT');
    return { user, school: newSchool };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

type SearchFilters = { search: string | null; city: string | null; boardId: string | null };

// Only approved schools can be found by students and parents.
export async function searchSchools(filters: SearchFilters): Promise<PublicSchoolRow[]> {
  const result = await pool.query<PublicSchoolRow>(
    `SELECT s.id, s.name, b.name AS board_name, s.school_type,
            s.city, s.district, s.state, s.class_from, s.class_to
     FROM schools s
     JOIN boards b ON b.id = s.board_id
     WHERE s.approval_status = 'approved'
       AND ($1::text IS NULL OR s.name ILIKE '%' || $1 || '%')
       AND ($2::text IS NULL OR s.city ILIKE $2)
       AND ($3::uuid IS NULL OR s.board_id = $3)
     ORDER BY s.name
     LIMIT 20`,
    [filters.search, filters.city, filters.boardId],
  );
  return result.rows;
}