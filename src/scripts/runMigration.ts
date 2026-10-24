/**
 * Runs the student_profiles v2 migration against the live database.
 * Usage: npx tsx --no-warnings src/scripts/runMigration.ts
 */
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import pg from 'pg';

const __dirname = dirname(fileURLToPath(import.meta.url));
const sql = readFileSync(
  join(__dirname, '../DBstucture/migrate_student_profile_v2.sql'),
  'utf8',
);

// Explicit params — not read from env so dotenv cannot override them.
const client = new pg.Client({
  host:     'localhost',
  port:     5432,
  database: 'schoolVerify',
  user:     'postgres',
  password: 'Priyanshu02@',
});

await client.connect();
console.log('Connected. Running migration…');

try {
  await client.query(sql);
  console.log('✅ Migration complete.');
} catch (err) {
  console.error('❌ Migration failed:', err);
  process.exit(1);
} finally {
  await client.end();
}
