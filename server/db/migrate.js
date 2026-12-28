import { pool } from '../config/db.js';
import { initializeDatabase } from './seed.js';

async function main() {
  try {
    console.log('Running REDBOND CMS schema migration & idempotent seed...');
    await initializeDatabase();
    console.log('Database migration and seeding complete.');
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
