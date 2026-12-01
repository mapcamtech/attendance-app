import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { authenticate, requireRole } from '../auth.js';
import { pool, query } from '../db.js';

const router = Router();
const managers = requireRole('super_admin', 'manager');
const administrators = requireRole('super_admin');

const personInput = z.object({
  firstName: z.string().trim().min(1).max(120),
  lastName: z.string().trim().min(1).max(120),
  phone: z.string().trim().max(40).optional().default(''),
  email: z.string().trim().email().optional().or(z.literal('')),
  externalReference: z.string().trim().max(120).optional().default(''),
  personType: z.enum(['employee', 'student', 'guardian', 'staff']).default('employee'),
  createLogin: z.boolean().default(true),
  initialPassword: z.string().min(8).max(200).optional(),
  role: z.enum(['employee', 'manager']).default('employee'),
});

function mapPerson(row) {
  return {
    id: row.id,
    organizationId: row.organization_id,
    personType: row.person_type,
    externalReference: row.external_reference || '',
    firstName: row.first_name,
    lastName: row.last_name,
    phone: row.phone || '',
    email: row.email || '',
    status: row.status,
    account: row.user_id ? { id: row.user_id, email: row.account_email, role: row.account_role, status: row.account_status } : null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const personSelect = `
  SELECT p.id, p.organization_id, p.person_type, p.external_reference, p.first_name,
         p.last_name, p.phone, p.email, p.status, p.created_at, p.updated_at,
         p.user_id, u.email AS account_email, u.role AS account_role, u.status AS account_status
    FROM people p
    LEFT JOIN users u ON u.id = p.user_id
   WHERE p.organization_id = $1`;

router.get('/', authenticate, managers, async (req, res) => {
  const search = String(req.query.search || '').trim();
  const status = String(req.query.status || 'active');
  const params = [req.auth.organizationId];
  const conditions = ['p.organization_id = $1'];
  if (status !== 'all') { params.push(status); conditions.push(`p.status = $${params.length}`); }
  if (search) {
    params.push(`%${search}%`);
    conditions.push(`(p.first_name ILIKE $${params.length} OR p.last_name ILIKE $${params.length} OR COALESCE(p.email, '') ILIKE $${params.length} OR COALESCE(p.external_reference, '') ILIKE $${params.length})`);
  }
  const result = await query(`${personSelect} AND ${conditions.slice(1).join(' AND ') || 'TRUE'} ORDER BY p.last_name, p.first_name`, params);
  return res.json({ people: result.rows.map(mapPerson) });
});

router.post('/', authenticate, managers, async (req, res) => {
  const parsed = personInput.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Enter a valid name and employee details' });
  const data = parsed.data;
  const role = req.auth.role === 'super_admin' ? data.role : 'employee';
  if (data.createLogin && (!data.email || !data.initialPassword)) return res.status(400).json({ error: 'Email and an initial password are required when creating a login' });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const personResult = await client.query(
      `INSERT INTO people (organization_id, person_type, external_reference, first_name, last_name, phone, email)
       VALUES ($1, $2, NULLIF($3, ''), $4, $5, NULLIF($6, ''), NULLIF($7, '')) RETURNING id`,
      [req.auth.organizationId, data.personType, data.externalReference, data.firstName, data.lastName, data.phone, data.email || '']
    );
    const personId = personResult.rows[0].id;
    let userId = null;
    if (data.createLogin) {
      const passwordHash = await bcrypt.hash(data.initialPassword, 12);
      const userResult = await client.query(
        `INSERT INTO users (organization_id, email, password_hash, role, first_name, last_name)
         VALUES ($1, lower($2), $3, $4, $5, $6) RETURNING id`,
        [req.auth.organizationId, data.email, passwordHash, role, data.firstName, data.lastName]
      );
      userId = userResult.rows[0].id;
      await client.query(`UPDATE people SET user_id = $1 WHERE id = $2`, [userId, personId]);
    }
    await client.query(`INSERT INTO audit_logs (organization_id, actor_user_id, action, entity_type, entity_id, metadata) VALUES ($1, $2, 'person.created', 'person', $3, $4)`, [req.auth.organizationId, req.auth.sub, personId, JSON.stringify({ createLogin: data.createLogin, role })]);
    await client.query('COMMIT');
    const result = await query(`${personSelect} AND p.id = $2`, [req.auth.organizationId, personId]);
    return res.status(201).json({ person: mapPerson(result.rows[0]) });
  } catch (error) {
    await client.query('ROLLBACK');
    if (error.code === '23505') return res.status(409).json({ error: 'An account with that email or employee reference already exists' });
    throw error;
  } finally {
    client.release();
  }
});

router.patch('/:id', authenticate, managers, async (req, res) => {
  const parsed = z.object({ firstName: z.string().trim().min(1).max(120), lastName: z.string().trim().min(1).max(120), phone: z.string().trim().max(40).optional().default(''), email: z.string().trim().email().optional().or(z.literal('')), externalReference: z.string().trim().max(120).optional().default('') }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Enter valid employee details' });
  const data = parsed.data;
  const result = await query(`UPDATE people SET first_name = $1, last_name = $2, phone = NULLIF($3, ''), email = NULLIF($4, ''), external_reference = NULLIF($5, ''), updated_at = now() WHERE id = $6 AND organization_id = $7 RETURNING id`, [data.firstName, data.lastName, data.phone, data.email || '', data.externalReference, req.params.id, req.auth.organizationId]);
  if (!result.rowCount) return res.status(404).json({ error: 'Person not found' });
  await query(`UPDATE users SET first_name = $1, last_name = $2 WHERE id = (SELECT user_id FROM people WHERE id = $3)`, [data.firstName, data.lastName, req.params.id]);
  const person = await query(`${personSelect} AND p.id = $2`, [req.auth.organizationId, req.params.id]);
  return res.json({ person: mapPerson(person.rows[0]) });
});

router.post('/:id/deactivate', authenticate, administrators, async (req, res) => {
  const result = await query(`UPDATE people SET status = 'inactive', updated_at = now() WHERE id = $1 AND organization_id = $2 RETURNING user_id`, [req.params.id, req.auth.organizationId]);
  if (!result.rowCount) return res.status(404).json({ error: 'Person not found' });
  if (result.rows[0].user_id) await query(`UPDATE users SET status = 'disabled', updated_at = now() WHERE id = $1 AND organization_id = $2`, [result.rows[0].user_id, req.auth.organizationId]);
  await query(`INSERT INTO audit_logs (organization_id, actor_user_id, action, entity_type, entity_id, metadata) VALUES ($1, $2, 'person.deactivated', 'person', $3, '{}'::jsonb)`, [req.auth.organizationId, req.auth.sub, req.params.id]);
  return res.json({ ok: true });
});

export default router;
