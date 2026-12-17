import fs from 'fs';
import path from 'path';
import { getPool, MIGRATION_SQL } from '../src/lib/db';

// Load .env if present
const envPath = path.resolve(process.cwd(), '.env');
if (fs.existsSync(envPath)) {
  const content = fs.readFileSync(envPath, 'utf-8');
  for (const line of content.split('\n')) {
    const trimmed = line.trim();
    if (trimmed && !trimmed.startsWith('#') && trimmed.includes('=')) {
      const idx = trimmed.indexOf('=');
      const k = trimmed.slice(0, idx).trim();
      const v = trimmed.slice(idx + 1).trim();
      if (!process.env[k]) {
        process.env[k] = v;
      }
    }
  }
}

async function run() {
  console.log('Running DecisionVerse Neon PostgreSQL migrations...');
  const pool = getPool();
  await pool.query(MIGRATION_SQL);
  const res = await pool.query(`
    SELECT table_name
    FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name LIKE 'dv_%'
    ORDER BY table_name;
  `);
  console.log(
    'Successfully migrated tables:',
    res.rows.map((r) => r.table_name)
  );
  await pool.end();
}

run().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
