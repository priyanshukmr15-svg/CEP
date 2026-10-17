import { pool } from '../config/db.js';

// Adds a PREVIOUS term (Term 2 2025-26) with feedback from the same demo students and
// parents, so reports can show change over time and "Most Improved" has data.
// Run seedDemo.ts first. Safe to run more than once.

// How good each demo school was in the previous term (today: Green .85, City .60, Riverside .35).
const previous: Record<string, { quality: number; weak: string[] }> = {
  '27150200201': { quality: 0.75, weak: ['computer_lab'] }, // Green Valley: improved a little
  '27150200202': { quality: 0.62, weak: ['library', 'ramps_accessibility'] }, // City Central: about the same
  '27150200203': { quality: 0.15, weak: [] }, // Riverside: improved a lot
};

type Question = { id: string; audience: string; answer_type: string; facility_category: string | null };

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

const client = await pool.connect();
try {
  const active = await client.query<{ id: string }>(
    'SELECT id FROM feedback_cycles WHERE is_active = true LIMIT 1',
  );
  const activeId = active.rows[0]?.id;
  if (!activeId) throw new Error('No active term. Run: npx tsx src/scripts/seed.ts');

  const questionResult = await client.query<Question>(
    'SELECT id, audience, answer_type, facility_category FROM questions WHERE is_active = true',
  );
  const questions = questionResult.rows;
  if (questions.length === 0) throw new Error('No questions. Run: npx tsx src/scripts/seed.ts');

  const schools = await client.query<{ id: string; udise_code: string }>(
    'SELECT id, udise_code FROM schools WHERE udise_code = ANY($1::text[]) ORDER BY udise_code',
    [Object.keys(previous)],
  );
  if (schools.rows.length === 0) throw new Error('No demo schools. Run: npx tsx src/scripts/seedDemo.ts');

  await client.query('BEGIN');

  let cycleId = (
    await client.query<{ id: string }>(
      "SELECT id FROM feedback_cycles WHERE academic_year = '2025-26' AND term_number = 2",
    )
  ).rows[0]?.id;

  if (!cycleId) {
    const created = await client.query<{ id: string }>(
      `INSERT INTO feedback_cycles (name, academic_year, term_number, start_date, end_date, is_active)
       VALUES ('Term 2 2025-26', '2025-26', 2, '2026-01-01', '2026-05-31', false)
       RETURNING id`,
    );
    cycleId = created.rows[0]?.id;
  }
  if (!cycleId) throw new Error('Could not create the previous term');

  const already = await client.query<{ n: number }>(
    'SELECT count(*)::int AS n FROM feedback_submissions WHERE cycle_id = $1',
    [cycleId],
  );
  if ((already.rows[0]?.n ?? 0) > 0) {
    console.log('History already exists, nothing to do');
    await client.query('ROLLBACK');
  } else {
    let seed = 5000;
    for (const school of schools.rows) {
      const settings = previous[school.udise_code];
      if (!settings) continue;
      const random = makeRandom((seed += 1));

      // the same people who answered in the current term answer again for the previous one
      const people = await client.query<{ audience: string; submitted_by: string; child_id: string | null }>(
        `SELECT audience, submitted_by, child_id FROM feedback_submissions
         WHERE school_id = $1 AND cycle_id = $2`,
        [school.id, activeId],
      );

      for (const person of people.rows) {
        const submission = await client.query<{ id: string }>(
          `INSERT INTO feedback_submissions (cycle_id, school_id, audience, submitted_by, child_id)
           VALUES ($1, $2, $3, $4, $5)
           RETURNING id`,
          [cycleId, school.id, person.audience, person.submitted_by, person.child_id],
        );
        const submissionId = submission.rows[0]?.id;
        if (!submissionId) throw new Error('Could not create submission');

        for (const q of questions) {
          if (q.audience !== person.audience || q.answer_type === 'text') continue;
          const isWeak = q.facility_category !== null && settings.weak.includes(q.facility_category);
          const chance = isWeak ? 0.15 : settings.quality;

          if (q.answer_type === 'yes_no') {
            await client.query(
              'INSERT INTO feedback_answers (submission_id, question_id, answer_bool) VALUES ($1, $2, $3)',
              [submissionId, q.id, random() < chance],
            );
          } else {
            const rating = Math.min(5, Math.max(1, Math.round(1 + 4 * (chance + (random() - 0.5) * 0.3))));
            await client.query(
              'INSERT INTO feedback_answers (submission_id, question_id, answer_number) VALUES ($1, $2, $3)',
              [submissionId, q.id, rating],
            );
          }
        }
      }
      console.log(`Added previous-term feedback for udise ${school.udise_code} (${people.rows.length} responses)`);
    }
    await client.query('COMMIT');
    console.log('Done: previous term "Term 2 2025-26" created');
  }
} catch (error) {
  await client.query('ROLLBACK');
  console.error(error);
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}