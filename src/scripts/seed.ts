import { pool } from '../config/db.js';

// Creates the current feedback term and the questionnaire. Safe to run more than once.

type Question = {
  audience: 'student' | 'parent';
  category: string;
  text: string;
  type: 'yes_no' | 'rating' | 'text';
  score: string | null; // which score category this question feeds (null = collected, not scored)
  facility: string | null; // which school claim this question can verify
  required: boolean;
};

function q(
  audience: 'student' | 'parent',
  category: string,
  text: string,
  type: 'yes_no' | 'rating' | 'text',
  score: string | null,
  facility: string | null,
  required = true,
): Question {
  return { audience, category, text, type, score, facility, required };
}

const questions: Question[] = [
  // ----- students (Class 7 to 12) -----
  q('student', 'toilets', 'Are the toilets clean and usable?', 'yes_no', 'basic_facilities', 'toilets'),
  q('student', 'drinking_water', 'Is clean drinking water available?', 'yes_no', 'basic_facilities', 'drinking_water'),
  q('student', 'classrooms', 'Rate your classrooms (light, seating, cleanliness) from 1 to 5', 'rating', 'basic_facilities', null),
  q('student', 'sports', 'Do you get regular sports or PT periods?', 'yes_no', 'sports', 'playground'),
  q('student', 'sports', 'Is sports equipment available for students to use?', 'yes_no', 'sports', 'sports_equipment'),
  q('student', 'library', 'Do you use the library and find it useful?', 'yes_no', 'learning_resources', 'library'),
  q('student', 'computer_lab', 'Are the computers in the computer lab working and available to you?', 'yes_no', 'learning_resources', 'computer_lab'),
  q('student', 'science_lab', 'Do you get to use the science lab?', 'yes_no', 'learning_resources', 'science_lab'),
  q('student', 'teaching', 'Rate your overall teaching experience from 1 to 5', 'rating', 'learning_resources', null),
  q('student', 'safety', 'Do you feel safe on the school campus?', 'yes_no', 'safety', null),
  q('student', 'safety', 'Does the school handle bullying complaints properly?', 'yes_no', 'safety', null),
  q('student', 'inclusion', 'Is the school accessible for students with disabilities (ramps, toilets)?', 'yes_no', 'inclusion', 'ramps_accessibility'),
  q('student', 'improvement', 'What is the one improvement you want first? (optional)', 'text', null, null, false),

  // ----- parents (Class 1 to 6) -----
  q('parent', 'toilets', 'Are the toilets clean and functional?', 'yes_no', 'basic_facilities', 'toilets'),
  q('parent', 'drinking_water', 'Is clean drinking water available at school?', 'yes_no', 'basic_facilities', 'drinking_water'),
  q('parent', 'classrooms', 'Rate the classroom environment from 1 to 5', 'rating', 'basic_facilities', null),
  q('parent', 'sports', 'Does your child take part in sports or physical activities at school?', 'yes_no', 'sports', 'playground'),
  q('parent', 'sports', 'Does the school provide sports equipment?', 'yes_no', 'sports', 'sports_equipment'),
  q('parent', 'library', 'Does your child get to use the school library?', 'yes_no', 'learning_resources', 'library'),
  q('parent', 'computer_lab', 'Does your child get to use a working computer lab?', 'yes_no', 'learning_resources', 'computer_lab'),
  q('parent', 'communication', 'Rate the communication from teachers from 1 to 5', 'rating', null, null),
  q('parent', 'safety', 'Do you feel the school campus is safe?', 'yes_no', 'safety', null),
  q('parent', 'inclusion', 'Is the school accessible for children with disabilities?', 'yes_no', 'inclusion', 'ramps_accessibility'),
  q('parent', 'overall', 'Rate your overall satisfaction with the school from 1 to 5', 'rating', null, null),
  q('parent', 'improvement', 'What is the one improvement you want first? (optional)', 'text', null, null, false),
];

try {
  const cycles = await pool.query<{ n: number }>('SELECT count(*)::int AS n FROM feedback_cycles');
  if ((cycles.rows[0]?.n ?? 0) === 0) {
    await pool.query(
      `INSERT INTO feedback_cycles (name, academic_year, term_number, start_date, end_date, is_active)
       VALUES ('Term 1 2026-27', '2026-27', 1, '2026-06-01', '2026-12-31', true)`,
    );
    console.log('Feedback term created: Term 1 2026-27');
  } else {
    console.log('Feedback term already exists, skipped');
  }

  const existing = await pool.query<{ n: number }>('SELECT count(*)::int AS n FROM questions');
  if ((existing.rows[0]?.n ?? 0) === 0) {
    let order = 0;
    for (const item of questions) {
      order += 1;
      await pool.query(
        `INSERT INTO questions
           (audience, category, question_text, answer_type, score_category, facility_category, is_required, sort_order)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [item.audience, item.category, item.text, item.type, item.score, item.facility, item.required, order],
      );
    }
    console.log(`Created ${questions.length} questions`);
  } else {
    console.log('Questions already exist, skipped');
  }
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await pool.end();
}