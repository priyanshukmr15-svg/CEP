import bcrypt from 'bcryptjs';
import type { PoolClient } from 'pg';
import { pool } from '../config/db.js';
import { buildSchoolReport } from '../services/scoring.service.js';
import {
  claimedFacilities,
  insertUser,
  makeRandom,
  submitDemoFeedback,
  type DemoQuestion,
  type DemoSchool,
} from './seedDemo.js';

type BoardKey = 'CBSE' | 'ICSE' | 'Government';
type City = 'Pune' | 'Mumbai' | 'Nashik' | 'Nagpur' | 'Lonavla';

type SchoolSpec = {
  board: BoardKey;
  type: 'private' | 'aided' | 'government';
  name: string;
  slug: string;
  udise: string;
  city: City;
  studentCount: number;
  quality: number;
  weak: string[];
  prevQuality: number;
  prevWeak: string[];
};

const BOARDS: { name: BoardKey; fullName: string; slug: string }[] = [
  { name: 'CBSE', fullName: 'Central Board of Secondary Education', slug: 'cbse' },
  { name: 'ICSE', fullName: 'Council for the Indian School Certificate Examinations', slug: 'icse' },
  { name: 'Government', fullName: 'Maharashtra State Government Board', slug: 'government' },
];

const DISTRICT_BY_CITY: Record<City, string> = {
  Pune: 'Pune',
  Mumbai: 'Mumbai',
  Nashik: 'Nashik',
  Nagpur: 'Nagpur',
  Lonavla: 'Pune',
};

const SCHOOLS: SchoolSpec[] = [
  // ── 10 CBSE schools ────────────────────────────────────────────────────────
  { board: 'CBSE', type: 'private', name: 'Delhi Public School Pune', slug: 'dps-pune', udise: '27250100101', city: 'Pune', studentCount: 10, quality: 0.90, weak: [], prevQuality: 0.84, prevWeak: [] },
  { board: 'CBSE', type: 'private', name: 'Kendriya Vidyalaya Southern Command', slug: 'kv-sc-pune', udise: '27250100102', city: 'Pune', studentCount: 9, quality: 0.84, weak: ['sports_equipment'], prevQuality: 0.80, prevWeak: ['sports_equipment'] },
  { board: 'CBSE', type: 'private', name: 'RN Podar School Santacruz', slug: 'rn-podar-mumbai', udise: '27250100103', city: 'Mumbai', studentCount: 10, quality: 0.81, weak: ['computer_lab'], prevQuality: 0.78, prevWeak: ['computer_lab'] },
  { board: 'CBSE', type: 'private', name: 'Army Public School Kirkee', slug: 'aps-kirkee', udise: '27250100104', city: 'Pune', studentCount: 8, quality: 0.73, weak: ['library'], prevQuality: 0.70, prevWeak: ['library'] },
  { board: 'CBSE', type: 'private', name: 'Centre Point School Katol Road', slug: 'cps-nagpur', udise: '27250100105', city: 'Nagpur', studentCount: 9, quality: 0.67, weak: ['science_lab'], prevQuality: 0.65, prevWeak: ['science_lab'] },
  { board: 'CBSE', type: 'aided', name: 'Bhavans BP Vidya Mandir', slug: 'bhavans-nagpur', udise: '27250100106', city: 'Nagpur', studentCount: 8, quality: 0.61, weak: ['toilets'], prevQuality: 0.59, prevWeak: ['toilets'] },
  { board: 'CBSE', type: 'private', name: 'Symbiosis Public School Nashik', slug: 'symbiosis-nashik', udise: '27250100107', city: 'Nashik', studentCount: 9, quality: 0.52, weak: ['computer_lab', 'library'], prevQuality: 0.86, prevWeak: [] }, // Drop #1 (6+ pts)
  { board: 'CBSE', type: 'private', name: 'Kaivalyadhama Vidya Niketan', slug: 'kaivalya-lonavla', udise: '27250100108', city: 'Lonavla', studentCount: 8, quality: 0.48, weak: ['drinking_water', 'playground'], prevQuality: 0.45, prevWeak: ['drinking_water'] },
  { board: 'CBSE', type: 'aided', name: 'Navrachana CBSE Academy Mumbai', slug: 'navrachana-mumbai', udise: '27250100109', city: 'Mumbai', studentCount: 8, quality: 0.36, weak: ['toilets', 'science_lab'], prevQuality: 0.34, prevWeak: ['toilets'] },
  { board: 'CBSE', type: 'private', name: 'Sahyadri Valley CBSE School', slug: 'sahyadri-nashik', udise: '27250100110', city: 'Nashik', studentCount: 8, quality: 0.28, weak: ['toilets', 'drinking_water', 'library'], prevQuality: 0.26, prevWeak: ['toilets'] },

  // ── 9 ICSE schools ─────────────────────────────────────────────────────────
  { board: 'ICSE', type: 'private', name: 'Cathedral and John Connon School', slug: 'cathedral-mumbai', udise: '27250100111', city: 'Mumbai', studentCount: 10, quality: 0.91, weak: [], prevQuality: 0.87, prevWeak: [] },
  { board: 'ICSE', type: 'private', name: 'The Bishops School Camp', slug: 'bishops-pune', udise: '27250100112', city: 'Pune', studentCount: 9, quality: 0.85, weak: ['ramps_accessibility'], prevQuality: 0.82, prevWeak: ['ramps_accessibility'] },
  { board: 'ICSE', type: 'private', name: 'Bombay Scottish School Mahim', slug: 'scottish-mumbai', udise: '27250100113', city: 'Mumbai', studentCount: 9, quality: 0.78, weak: ['playground'], prevQuality: 0.76, prevWeak: ['playground'] },
  { board: 'ICSE', type: 'private', name: 'St Marys ICSE School Pune', slug: 'st-marys-pune', udise: '27250100114', city: 'Pune', studentCount: 8, quality: 0.70, weak: ['computer_lab'], prevQuality: 0.68, prevWeak: ['computer_lab'] },
  { board: 'ICSE', type: 'private', name: 'Wisdom High International Nashik', slug: 'wisdom-nashik', udise: '27250100115', city: 'Nashik', studentCount: 9, quality: 0.63, weak: ['science_lab'], prevQuality: 0.60, prevWeak: ['science_lab'] },
  { board: 'ICSE', type: 'private', name: 'Ryewood International School Lonavla', slug: 'ryewood-lonavla', udise: '27250100116', city: 'Lonavla', studentCount: 8, quality: 0.50, weak: ['library', 'drinking_water'], prevQuality: 0.84, prevWeak: [] }, // Drop #2 (6+ pts)
  { board: 'ICSE', type: 'aided', name: 'Mount Carmel Convent Nagpur', slug: 'carmel-nagpur', udise: '27250100117', city: 'Nagpur', studentCount: 8, quality: 0.45, weak: ['sports_equipment', 'toilets'], prevQuality: 0.43, prevWeak: ['sports_equipment'] },
  { board: 'ICSE', type: 'private', name: 'Silver Oak ICSE Academy Nashik', slug: 'silver-oak-nashik', udise: '27250100118', city: 'Nashik', studentCount: 8, quality: 0.35, weak: ['toilets', 'computer_lab'], prevQuality: 0.33, prevWeak: ['toilets'] },
  { board: 'ICSE', type: 'aided', name: 'Deccan Heritage ICSE Nagpur', slug: 'deccan-nagpur', udise: '27250100119', city: 'Nagpur', studentCount: 8, quality: 0.27, weak: ['library', 'toilets', 'science_lab'], prevQuality: 0.25, prevWeak: ['library'] },

  // ── 8 Government schools ───────────────────────────────────────────────────
  { board: 'Government', type: 'government', name: 'Zilla Parishad High School Lonavla', slug: 'zp-lonavla', udise: '27250100120', city: 'Lonavla', studentCount: 10, quality: 0.86, weak: ['computer_lab'], prevQuality: 0.81, prevWeak: ['computer_lab'] },
  { board: 'Government', type: 'government', name: 'PMC Savitribai Phule Vidyalaya', slug: 'pmc-phule-pune', udise: '27250100121', city: 'Pune', studentCount: 9, quality: 0.79, weak: ['science_lab'], prevQuality: 0.74, prevWeak: ['science_lab'] },
  { board: 'Government', type: 'government', name: 'BMC Worli Seaface Secondary School', slug: 'bmc-worli-mumbai', udise: '27250100122', city: 'Mumbai', studentCount: 9, quality: 0.71, weak: ['library'], prevQuality: 0.68, prevWeak: ['library'] },
  { board: 'Government', type: 'government', name: 'NMC Dr Ambedkar Madhyamik Vidyalaya', slug: 'nmc-ambedkar-nashik', udise: '27250100123', city: 'Nashik', studentCount: 8, quality: 0.60, weak: ['toilets'], prevQuality: 0.58, prevWeak: ['toilets'] },
  { board: 'Government', type: 'government', name: 'Patwardhan Government High School', slug: 'patwardhan-nagpur', udise: '27250100124', city: 'Nagpur', studentCount: 9, quality: 0.46, weak: ['toilets', 'drinking_water'], prevQuality: 0.82, prevWeak: [] }, // Drop #3 (6+ pts)
  { board: 'Government', type: 'government', name: 'Government Girls High School Pune', slug: 'gghs-pune', udise: '27250100125', city: 'Pune', studentCount: 8, quality: 0.42, weak: ['computer_lab', 'ramps_accessibility'], prevQuality: 0.40, prevWeak: ['computer_lab'] },
  { board: 'Government', type: 'government', name: 'BMC Dharavi Transit Camp School', slug: 'bmc-dharavi-mumbai', udise: '27250100126', city: 'Mumbai', studentCount: 8, quality: 0.34, weak: ['toilets', 'library'], prevQuality: 0.31, prevWeak: ['toilets'] },
  { board: 'Government', type: 'government', name: 'Zilla Parishad Madhyamik Shala Nagpur', slug: 'zp-nagpur', udise: '27250100127', city: 'Nagpur', studentCount: 8, quality: 0.25, weak: ['toilets', 'drinking_water', 'science_lab'], prevQuality: 0.24, prevWeak: ['toilets'] },
];

const STUDENT_FIRST_NAMES = [
  'Aarav', 'Ananya', 'Rohan', 'Sneha', 'Vivaan', 'Ishita', 'Aditya', 'Kavya', 'Siddharth', 'Meera',
];
const STUDENT_LAST_NAMES = [
  'Kulkarni', 'Deshmukh', 'Patil', 'Joshi', 'Mehta', 'Sharma', 'Gokhale', 'Sawant', 'Nair', 'Bhosale',
];
const GUARDIAN_FIRST_NAMES = [
  'Rajesh', 'Sunita', 'Prakash', 'Vandana', 'Suresh', 'Neha', 'Mahesh', 'Kavita', 'Deepak', 'Ashwini',
];
const SECTIONS = ['A', 'B', 'C'] as const;

async function ensureBoard(client: PoolClient, name: string, fullName: string): Promise<string> {
  await client.query(
    `INSERT INTO boards (name, full_name) VALUES ($1, $2) ON CONFLICT (name) DO NOTHING`,
    [name, fullName],
  );
  const res = await client.query<{ id: string }>('SELECT id FROM boards WHERE name = $1', [name]);
  const id = res.rows[0]?.id;
  if (!id) throw new Error(`Could not resolve board ${name}`);
  return id;
}

async function ensureUser(
  client: PoolClient,
  passwordHash: string,
  fullName: string,
  email: string,
  role: string,
): Promise<string> {
  const existing = await client.query<{ id: string }>('SELECT id FROM users WHERE email = $1', [email]);
  if (existing.rows[0]?.id) return existing.rows[0].id;
  return insertUser(client, passwordHash, fullName, email, role);
}

async function ensureCycle(
  client: PoolClient,
  opts: {
    name: string;
    academicYear: string;
    termNumber: number;
    startDate: string;
    endDate: string;
    isActive: boolean;
  },
): Promise<{ id: string; name: string }> {
  const existing = await client.query<{ id: string; name: string }>(
    `SELECT id, name FROM feedback_cycles WHERE academic_year = $1 AND term_number = $2 LIMIT 1`,
    [opts.academicYear, opts.termNumber],
  );
  if (existing.rows[0]) return existing.rows[0];

  const created = await client.query<{ id: string; name: string }>(
    `INSERT INTO feedback_cycles (name, academic_year, term_number, start_date, end_date, is_active)
     VALUES ($1, $2, $3, $4::date, $5::date, $6)
     RETURNING id, name`,
    [opts.name, opts.academicYear, opts.termNumber, opts.startDate, opts.endDate, opts.isActive],
  );
  const row = created.rows[0];
  if (!row) throw new Error(`Could not create cycle ${opts.name}`);
  return row;
}

async function hasSubmission(
  client: PoolClient,
  cycleId: string,
  schoolId: string,
  userId: string,
): Promise<boolean> {
  const res = await client.query(
    `SELECT 1 FROM feedback_submissions
     WHERE cycle_id = $1 AND school_id = $2 AND submitted_by = $3 AND audience = 'student'`,
    [cycleId, schoolId, userId],
  );
  return (res.rowCount ?? 0) > 0;
}

const client = await pool.connect();
const seededSchools: { board: BoardKey; name: string; id: string; adminEmail: string }[] = [];
const boardAdminLogins: { board: BoardKey; email: string }[] = [];
let activeCycle: { id: string; name: string };
let latestClosedCycle: { id: string; name: string };

try {
  const questionResult = await client.query<DemoQuestion>(
    'SELECT id, audience, answer_type, facility_category FROM questions WHERE is_active = true',
  );
  const questions = questionResult.rows;
  if (questions.length === 0) {
    throw new Error('No questions found. Run: npx tsx src/scripts/seed.ts');
  }

  const passwordHash = await bcrypt.hash('Demo@1234', 10);

  await client.query('BEGIN');

  // 1. Ensure terms exist: 1 active term + 2 closed terms (latest closed & term before it)
  const existingActive = await client.query<{ id: string; name: string }>(
    'SELECT id, name FROM feedback_cycles WHERE is_active = true LIMIT 1',
  );
  activeCycle = existingActive.rows[0] ?? await ensureCycle(client, {
    name: 'Term 1 2026-27',
    academicYear: '2026-27',
    termNumber: 1,
    startDate: '2026-06-01',
    endDate: '2026-12-31',
    isActive: true,
  });

  latestClosedCycle = await ensureCycle(client, {
    name: 'Term 2 2025-26',
    academicYear: '2025-26',
    termNumber: 2,
    startDate: '2026-01-01',
    endDate: '2026-05-31',
    isActive: false,
  });

  const prevClosedCycle = await ensureCycle(client, {
    name: 'Term 1 2025-26',
    academicYear: '2025-26',
    termNumber: 1,
    startDate: '2025-06-01',
    endDate: '2025-12-31',
    isActive: false,
  });

  // 2. Ensure boards & one board admin per board
  const boardIds = new Map<BoardKey, string>();
  for (const b of BOARDS) {
    const boardId = await ensureBoard(client, b.name, b.fullName);
    boardIds.set(b.name, boardId);

    const adminEmail = `demo.board_admin.${b.slug}@demo.example`;
    const boardAdminId = await ensureUser(client, passwordHash, `${b.name} Board Admin`, adminEmail, 'board_admin');
    await client.query(
      `INSERT INTO board_admins (user_id, board_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
      [boardAdminId, boardId],
    );
    boardAdminLogins.push({ board: b.name, email: adminEmail });
  }

  // 3. Create 27 approved schools, school admins, facilities, students, and feedback
  for (const [index, s] of SCHOOLS.entries()) {
    const boardId = boardIds.get(s.board);
    if (!boardId) throw new Error(`Missing boardId for ${s.board}`);

    const adminEmail = `demo.school_admin.${s.slug}@demo.example`;
    const adminId = await ensureUser(client, passwordHash, `${s.name} Principal`, adminEmail, 'school_admin');

    const existingSchool = await client.query<{ id: string }>(
      'SELECT id FROM schools WHERE udise_code = $1',
      [s.udise],
    );
    let schoolId = existingSchool.rows[0]?.id;
    if (!schoolId) {
      const inserted = await client.query<{ id: string }>(
        `INSERT INTO schools (name, udise_code, board_id, school_type, city, district, state, class_from, class_to, approval_status)
         VALUES ($1, $2, $3, $4, $5, $6, 'Maharashtra', 1, 12, 'approved')
         RETURNING id`,
        [s.name, s.udise, boardId, s.type, s.city, DISTRICT_BY_CITY[s.city]],
      );
      schoolId = inserted.rows[0]?.id;
      if (!schoolId) throw new Error(`Could not insert school ${s.name}`);
    }

    await client.query(
      `INSERT INTO school_admins (user_id, school_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
      [adminId, schoolId],
    );

    const facCount = await client.query<{ n: number }>(
      'SELECT count(*)::int AS n FROM school_facilities WHERE school_id = $1',
      [schoolId],
    );
    if ((facCount.rows[0]?.n ?? 0) === 0) {
      for (const f of claimedFacilities) {
        await client.query(
          `INSERT INTO school_facilities (school_id, category, status, description)
           VALUES ($1, $2, 'available', $3)`,
          [schoolId, f.category, f.description],
        );
      }
    }

    const currentRandom = makeRandom(2000 + index * 17);
    const closedRandom = makeRandom(3000 + index * 17);
    const prevRandom = makeRandom(4000 + index * 17);

    const currentSchoolSpec: DemoSchool = {
      name: s.name,
      udise: s.udise,
      adminEmail,
      type: s.type,
      quality: s.quality,
      weak: s.weak,
    };
    const prevSchoolSpec: DemoSchool = {
      name: s.name,
      udise: s.udise,
      adminEmail,
      type: s.type,
      quality: s.prevQuality,
      weak: s.prevWeak,
    };

    for (let i = 1; i <= s.studentCount; i++) {
      const firstName = STUDENT_FIRST_NAMES[(index + i) % STUDENT_FIRST_NAMES.length]!;
      const lastName = STUDENT_LAST_NAMES[(index * 3 + i) % STUDENT_LAST_NAMES.length]!;
      const guardianFirst = GUARDIAN_FIRST_NAMES[(index + i) % GUARDIAN_FIRST_NAMES.length]!;
      const studentEmail = `demo.${s.slug}.${i}@demo.example`;
      const classLevel = 7 + ((i - 1) % 6);
      const section = SECTIONS[(i - 1) % SECTIONS.length]!;
      const dobYear = 2016 - classLevel;
      const dob = `${dobYear}-0${((i - 1) % 9) + 1}-15`;
      const studentIdNum = `${s.slug.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)}-2026-${String(i).padStart(2, '0')}`;

      const userId = await ensureUser(client, passwordHash, `${firstName} ${lastName}`, studentEmail, 'student');
      await client.query(
        `INSERT INTO student_profiles
           (user_id, school_id, class_level, section, academic_year, date_of_birth, student_id_number, guardian_name, approval_status)
         VALUES ($1, $2, $3, $4, '2026-27', $5::date, $6, $7, 'approved')
         ON CONFLICT (user_id) DO NOTHING`,
        [userId, schoolId, classLevel, section, dob, studentIdNum, `${guardianFirst} ${lastName}`],
      );

      if (!(await hasSubmission(client, activeCycle.id, schoolId, userId))) {
        await submitDemoFeedback(client, {
          cycleId: activeCycle.id,
          schoolId,
          audience: 'student',
          userId,
          childId: null,
          school: currentSchoolSpec,
          questions,
          random: currentRandom,
        });
      }

      if (!(await hasSubmission(client, latestClosedCycle.id, schoolId, userId))) {
        await submitDemoFeedback(client, {
          cycleId: latestClosedCycle.id,
          schoolId,
          audience: 'student',
          userId,
          childId: null,
          school: currentSchoolSpec,
          questions,
          random: closedRandom,
        });
      }

      if (!(await hasSubmission(client, prevClosedCycle.id, schoolId, userId))) {
        await submitDemoFeedback(client, {
          cycleId: prevClosedCycle.id,
          schoolId,
          audience: 'student',
          userId,
          childId: null,
          school: prevSchoolSpec,
          questions,
          random: prevRandom,
        });
      }
    }

    seededSchools.push({ board: s.board, name: s.name, id: schoolId, adminEmail });
  }

  await client.query('COMMIT');

  // 4. Print summary table + one school admin and one board admin login per board
  const summaryRows: {
    board: string;
    school: string;
    responses: number;
    overallScore: number | null;
  }[] = [];

  for (const s of seededSchools) {
    const report = await buildSchoolReport(s.id, latestClosedCycle);
    summaryRows.push({
      board: s.board,
      school: s.name,
      responses: report.responses.total,
      overallScore: report.overallScore,
    });
  }

  console.log(`\nSeeded ${seededSchools.length} schools (${latestClosedCycle.name} & ${activeCycle.name}):`);
  console.table(summaryRows);

  console.log('Sample logins (password for all accounts: Demo@1234):');
  for (const b of BOARDS) {
    const boardAdmin = boardAdminLogins.find((a) => a.board === b.name);
    const schoolAdmin = seededSchools.find((s) => s.board === b.name);
    console.log(`  [${b.name}]`);
    console.log(`    board_admin:  ${boardAdmin?.email}`);
    console.log(`    school_admin: ${schoolAdmin?.adminEmail} (${schoolAdmin?.name})`);
  }
} catch (error) {
  await client.query('ROLLBACK');
  console.error(error);
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}
