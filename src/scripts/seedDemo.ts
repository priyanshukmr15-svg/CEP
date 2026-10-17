import bcrypt from 'bcryptjs';
import type { PoolClient } from 'pg';
import { pool } from '../config/db.js';

// Creates 3 demo schools with fake approved students and parents who have already
// submitted feedback, so reports and rankings look real. Safe to run more than once.
// All demo accounts use the password: password123

type DemoSchool = {
  name: string;
  udise: string;
  adminEmail: string;
  type: string;
  quality: number; // chance of a positive answer, 0 to 1
  weak: string[]; // facilities the school claims but people say do not really work
};

const demoSchools: DemoSchool[] = [
  { name: 'Green Valley Public School', udise: '27150200201', adminEmail: 'green.admin@example.com', type: 'private', quality: 0.85, weak: ['computer_lab'] },
  { name: 'City Central School', udise: '27150200202', adminEmail: 'city.admin@example.com', type: 'aided', quality: 0.6, weak: ['library', 'ramps_accessibility'] },
  { name: 'Riverside Municipal School', udise: '27150200203', adminEmail: 'riverside.admin@example.com', type: 'municipal', quality: 0.35, weak: [] },
];

const claimedFacilities: { category: string; description: string }[] = [
  { category: 'toilets', description: 'Separate toilets for boys and girls' },
  { category: 'drinking_water', description: 'RO water on every floor' },
  { category: 'playground', description: 'Daily sports period' },
  { category: 'sports_equipment', description: 'Cricket, football, badminton' },
  { category: 'library', description: 'Library with 5000 books' },
  { category: 'computer_lab', description: '25 computers for Classes 6 to 12' },
  { category: 'science_lab', description: 'Physics, chemistry, biology labs' },
  { category: 'ramps_accessibility', description: 'Ramps at main entrance' },
];

type DemoQuestion = {
  id: string;
  audience: string;
  answer_type: string;
  facility_category: string | null;
};

// Small repeatable random generator, so the demo data is the same every time.
function makeRandom(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function insertUser(
  client: PoolClient,
  passwordHash: string,
  fullName: string,
  email: string,
  role: string,
): Promise<string> {
  const result = await client.query<{ id: string }>(
    `INSERT INTO users (full_name, email, password_hash, role, is_verified)
     VALUES ($1, $2, $3, $4, true)
     RETURNING id`,
    [fullName, email, passwordHash, role],
  );
  const id = result.rows[0]?.id;
  if (!id) throw new Error('Could not create user');
  return id;
}

type FeedbackJob = {
  cycleId: string;
  schoolId: string;
  audience: 'student' | 'parent';
  userId: string;
  childId: string | null;
  school: DemoSchool;
  questions: DemoQuestion[];
  random: () => number;
};

async function submitDemoFeedback(client: PoolClient, job: FeedbackJob) {
  const submission = await client.query<{ id: string }>(
    `INSERT INTO feedback_submissions (cycle_id, school_id, audience, submitted_by, child_id)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id`,
    [job.cycleId, job.schoolId, job.audience, job.userId, job.childId],
  );
  const submissionId = submission.rows[0]?.id;
  if (!submissionId) throw new Error('Could not create submission');

  for (const q of job.questions) {
    if (q.audience !== job.audience || q.answer_type === 'text') continue;

    const isWeak = q.facility_category !== null && job.school.weak.includes(q.facility_category);
    const chance = isWeak ? 0.15 : job.school.quality;

    if (q.answer_type === 'yes_no') {
      await client.query(
        'INSERT INTO feedback_answers (submission_id, question_id, answer_bool) VALUES ($1, $2, $3)',
        [submissionId, q.id, job.random() < chance],
      );
    } else {
      const rating = Math.min(5, Math.max(1, Math.round(1 + 4 * (chance + (job.random() - 0.5) * 0.3))));
      await client.query(
        'INSERT INTO feedback_answers (submission_id, question_id, answer_number) VALUES ($1, $2, $3)',
        [submissionId, q.id, rating],
      );
    }
  }
}

const client = await pool.connect();
try {
  const existing = await client.query<{ n: number }>(
    'SELECT count(*)::int AS n FROM schools WHERE udise_code = ANY($1::text[])',
    [demoSchools.map((s) => s.udise)],
  );
  if ((existing.rows[0]?.n ?? 0) > 0) {
    console.log('Demo data already exists, nothing to do');
  } else {
    const board = await client.query<{ id: string }>("SELECT id FROM boards WHERE name = 'CBSE'");
    const boardId = board.rows[0]?.id;
    if (!boardId) throw new Error('Board CBSE not found');

    const cycle = await client.query<{ id: string }>(
      'SELECT id FROM feedback_cycles WHERE is_active = true LIMIT 1',
    );
    const cycleId = cycle.rows[0]?.id;
    if (!cycleId) throw new Error('No active feedback term. Run: npx tsx src/scripts/seed.ts');

    const questionResult = await client.query<DemoQuestion>(
      'SELECT id, audience, answer_type, facility_category FROM questions WHERE is_active = true',
    );
    const questions = questionResult.rows;
    if (questions.length === 0) throw new Error('No questions. Run: npx tsx src/scripts/seed.ts');

    const passwordHash = await bcrypt.hash('password123', 10);

    await client.query('BEGIN');

    // A board admin for the CBSE board (skipped if the email is already taken)
    const boardAdmin = await client.query<{ id: string }>(
      `INSERT INTO users (full_name, email, password_hash, role, is_verified)
       VALUES ('CBSE Board Admin', 'board.admin@example.com', $1, 'board_admin', true)
       ON CONFLICT (email) DO NOTHING
       RETURNING id`,
      [passwordHash],
    );
    const boardAdminId = boardAdmin.rows[0]?.id;
    if (boardAdminId) {
      await client.query('INSERT INTO board_admins (user_id, board_id) VALUES ($1, $2)', [boardAdminId, boardId]);
    }

    for (const [index, school] of demoSchools.entries()) {
      const n = index + 1;
      const random = makeRandom(1000 + n);

      const adminId = await insertUser(client, passwordHash, `${school.name} Principal`, school.adminEmail, 'school_admin');
      const schoolResult = await client.query<{ id: string }>(
        `INSERT INTO schools (name, udise_code, board_id, school_type, city, district, state, class_from, class_to)
         VALUES ($1, $2, $3, $4, 'Demo City', 'Demo District', 'Demo State', 1, 12)
         RETURNING id`,
        [school.name, school.udise, boardId, school.type],
      );
      const schoolId = schoolResult.rows[0]?.id;
      if (!schoolId) throw new Error('Could not create school');

      await client.query('INSERT INTO school_admins (user_id, school_id) VALUES ($1, $2)', [adminId, schoolId]);

      for (const f of claimedFacilities) {
        await client.query(
          `INSERT INTO school_facilities (school_id, category, status, description)
           VALUES ($1, $2, 'available', $3)`,
          [schoolId, f.category, f.description],
        );
      }

      // 20 approved students (Class 7 to 12), each with submitted feedback
      for (let i = 1; i <= 20; i++) {
        const userId = await insertUser(client, passwordHash, `Demo Student ${n}-${i}`, `student${n}_${i}@demo.example`, 'student');
        await client.query(
          `INSERT INTO student_profiles (user_id, school_id, class_level, academic_year, approval_status)
           VALUES ($1, $2, $3, '2026-27', 'approved')`,
          [userId, schoolId, 7 + (i % 6)],
        );
        await submitDemoFeedback(client, { cycleId, schoolId, audience: 'student', userId, childId: null, school, questions, random });
      }

      // 10 parents, each with one approved child (Class 1 to 6)
      for (let i = 1; i <= 10; i++) {
        const userId = await insertUser(client, passwordHash, `Demo Parent ${n}-${i}`, `parent${n}_${i}@demo.example`, 'parent');
        const childResult = await client.query<{ id: string }>(
          `INSERT INTO children (parent_id, full_name, relationship, class_level, school_id, academic_year, approval_status)
           VALUES ($1, $2, 'Parent', $3, $4, '2026-27', 'approved')
           RETURNING id`,
          [userId, `Demo Child ${n}-${i}`, 1 + (i % 6), schoolId],
        );
        const childId = childResult.rows[0]?.id;
        if (!childId) throw new Error('Could not create child');
        await submitDemoFeedback(client, { cycleId, schoolId, audience: 'parent', userId, childId, school, questions, random });
      }

      console.log(`Created ${school.name} (30 responses)`);
    }

    await client.query('COMMIT');
    console.log('Done. Demo logins (password: password123):');
    console.log('  school admins: green.admin@example.com, city.admin@example.com, riverside.admin@example.com');
    console.log('  board admin:   board.admin@example.com');
  }
} catch (error) {
  await client.query('ROLLBACK');
  console.error(error);
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}