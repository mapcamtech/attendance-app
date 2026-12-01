import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool } from '../src/db.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const migration = await fs.readFile(path.join(here, '..', 'migrations', '001_initial.sql'), 'utf8');

try {
  await pool.query(migration);
  console.log('Migration applied successfully');
} finally {
  await pool.end();
}
