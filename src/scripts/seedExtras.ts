import { pool } from '../config/db.js';

// Adds demo comments (pending moderation), safety reports and evidence links to the
// demo schools. Run seedDemo.ts first. Safe to run more than once.

const demoUdise = ['27150200201', '27150200202', '27150200203'];

const comments = [
  'Please repair the toilets on the second floor',
  'We need more sports equipment for everyone',
  'The computer lab needs more working computers',
  'The library should stay open after school',
  'Please add a ramp for wheelchair users',
  'Drinking water is often not clean',
  'We need more science teachers',
];

try {
  const already = await pool.query<{ n: number }>(
    'SELECT count(*)::int AS n FROM feedback_answers WHERE answer_text IS NOT NULL',
  );
  if ((already.rows[0]?.n ?? 0) > 0) {
    console.log('Extras already exist, nothing to do');
  } else {
    const question = await pool.query<{ id: string }>(
      "SELECT id FROM questions WHERE audience = 'student' AND category = 'improvement' LIMIT 1",
    );
    const questionId = question.rows[0]?.id;
    if (!questionId) throw new Error('No improvement question. Run: npx tsx src/scripts/seed.ts');

    const schools = await pool.query<{ id: string; udise_code: string }>(
      'SELECT id, udise_code FROM schools WHERE udise_code = ANY($1::text[]) ORDER BY udise_code',
      [demoUdise],
    );
    if (schools.rows.length === 0) throw new Error('No demo schools. Run: npx tsx src/scripts/seedDemo.ts');

    let n = 0;
    for (const school of schools.rows) {
      const submissions = await pool.query<{ id: string; submitted_by: string }>(
        `SELECT id, submitted_by FROM feedback_submissions
         WHERE school_id = $1 AND audience = 'student'
         ORDER BY submitted_at, id
         LIMIT 6`,
        [school.id],
      );

      // comments waiting for moderation
      for (const sub of submissions.rows) {
        const text = comments[n % comments.length] ?? 'No comment';
        n += 1;
        await pool.query(
          `INSERT INTO feedback_answers (submission_id, question_id, answer_text, moderation_status)
           VALUES ($1, $2, $3, 'pending')`,
          [sub.id, questionId, text],
        );
      }

      // two private safety reports, one of them already older than 72 hours
      const reporter = submissions.rows[0]?.submitted_by;
      if (reporter) {
        await pool.query(
          `INSERT INTO safety_reports (reporter_id, school_id, category, description, created_at)
           VALUES ($1, $2, 'safety', 'The staircase railing near the library is broken.', now() - interval '4 days')`,
          [reporter, school.id],
        );
        await pool.query(
          `INSERT INTO safety_reports (reporter_id, school_id, category, description)
           VALUES ($1, $2, 'bullying', 'Some older students bully juniors near the canteen.')`,
          [reporter, school.id],
        );
      }

      // evidence links for two claims
      const admin = await pool.query<{ user_id: string }>(
        'SELECT user_id FROM school_admins WHERE school_id = $1 LIMIT 1',
        [school.id],
      );
      const adminId = admin.rows[0]?.user_id;
      if (adminId) {
        for (const category of ['computer_lab', 'library']) {
          const facility = await pool.query<{ id: string }>(
            'SELECT id FROM school_facilities WHERE school_id = $1 AND category = $2',
            [school.id, category],
          );
          const facilityId = facility.rows[0]?.id;
          if (facilityId) {
            await pool.query(
              `INSERT INTO evidence_files (school_id, facility_id, uploaded_by, file_type, storage_key, original_name)
               VALUES ($1, $2, $3, 'photo', $4, $5)`,
              [
                school.id,
                facilityId,
                adminId,
                `https://example.com/evidence/${school.udise_code}-${category}.jpg`,
                `${category.replace('_', ' ')} photo`,
              ],
            );
          }
        }
      }
    }
    console.log('Created demo comments, safety reports and evidence links');
  }
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await pool.end();
}