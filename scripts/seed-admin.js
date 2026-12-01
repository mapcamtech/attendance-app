import bcrypt from 'bcryptjs';
import pg from 'pg';
import 'dotenv/config';

const required = [
  'DATABASE_URL',
  'ORG_NAME',
  'ORG_SLUG',
  'ADMIN_EMAIL',
  'ADMIN_FIRST_NAME',
  'ADMIN_LAST_NAME',
  'ADMIN_PASSWORD',
];

for (const name of required) {
  if (!process.env[name]) throw new Error(`Missing ${name}`);
}

const { Pool } = pg;
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: false } : false,
});

const client = await pool.connect();
try {
  await client.query('BEGIN');

  const organization = await client.query(
    `INSERT INTO organizations (name, slug)
     VALUES ($1, lower($2))
     ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, updated_at = now()
     RETURNING id, name, slug`,
    [process.env.ORG_NAME, process.env.ORG_SLUG]
  );

  const organizationId = organization.rows[0].id;
  const passwordHash = await bcrypt.hash(process.env.ADMIN_PASSWORD, 12);

  const user = await client.query(
    `INSERT INTO users
      (organization_id, email, password_hash, role, first_name, last_name, status)
     VALUES ($1, lower($2), $3, 'super_admin', $4, $5, 'active')
     ON CONFLICT (organization_id, email)
     DO UPDATE SET password_hash = EXCLUDED.password_hash,
                   role = 'super_admin',
                   first_name = EXCLUDED.first_name,
                   last_name = EXCLUDED.last_name,
                   status = 'active',
                   updated_at = now()
     RETURNING id, email, role`,
    [
      organizationId,
      process.env.ADMIN_EMAIL,
      passwordHash,
      process.env.ADMIN_FIRST_NAME,
      process.env.ADMIN_LAST_NAME,
    ]
  );

  await client.query('COMMIT');
  console.log(JSON.stringify({ organization: organization.rows[0], user: user.rows[0] }));
} catch (error) {
  await client.query('ROLLBACK');
  throw error;
} finally {
  client.release();
  await pool.end();
}
