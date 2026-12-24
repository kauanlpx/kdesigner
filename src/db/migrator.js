import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_MIGRATIONS_DIR = path.join(__dirname, 'migrations');

/**
 * Executes pending SQL migrations inside individual transactions.
 * Idempotent: tracks applied files in `schema_migrations`.
 * @param {import('node:sqlite').DatabaseSync} db
 * @param {string} [migrationsDir]
 * @returns {string[]} Newly applied migration filenames.
 */
export function runMigrations(db, migrationsDir = DEFAULT_MIGRATIONS_DIR) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  const appliedRows = db.prepare('SELECT filename FROM schema_migrations').all();
  const appliedSet = new Set(appliedRows.map((row) => row.filename));
  const newlyApplied = [];

  for (const filename of files) {
    if (appliedSet.has(filename)) {
      continue;
    }

    const sql = fs.readFileSync(path.join(migrationsDir, filename), 'utf8');
    db.exec('BEGIN IMMEDIATE;');
    try {
      db.exec(sql);
      db.prepare('INSERT INTO schema_migrations (filename) VALUES (?)').run(filename);
      db.exec('COMMIT;');
      newlyApplied.push(filename);
    } catch (error) {
      db.exec('ROLLBACK;');
      throw new Error(`Migration failed (${filename}): ${error.message}`, { cause: error });
    }
  }

  return newlyApplied;
}
