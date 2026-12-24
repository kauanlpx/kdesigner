import { loadConfig } from '../config.js';
import { openDatabase } from './connection.js';
import { runMigrations } from './migrator.js';

const command = process.argv[2] || 'migrate';
const config = loadConfig();
const db = openDatabase(config.dbPath);

try {
  if (command === 'migrate') {
    const applied = runMigrations(db);
    console.log(
      applied.length > 0
        ? `Applied migrations: ${applied.join(', ')}`
        : 'Database is already up to date.'
    );
  } else {
    console.error(`Unknown database command: ${command}`);
    process.exitCode = 1;
  }
} finally {
  db.close();
}
