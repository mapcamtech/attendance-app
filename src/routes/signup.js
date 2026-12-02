import express from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { query } from '../db.js';

const router = express.Router();
const signupSchema = z.object({
  organizationType: z.enum(['school', 'company']), organizationName: z.string().trim().min(2).max(160), organizationSlug: z.string().trim().min(2).max(120).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/), address: z.string().trim().min(2).max(240), organizationPhone: z.string().trim().min(5).max(40), website: z.string().trim().max(200).optional().or(z.literal('')), adminFirstName: z.string().trim().min(1).max(80), adminLastName: z.string().trim().min(1).max(80), adminEmail: z.string().trim().email().max(200), password: z.string().min(8).max(200)
});
async function columns(table) { const result = await query(`SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = $1`, [table]); return new Set(result.rows.map(row => row.column_name)); }
async function insertKnown(table, values) { const available = await columns(table); const entries = Object.entries(values).filter(([key, value]) => available.has(key) && value !== undefined); if (!entries.length) throw new Error(`No writable columns found for ${table}`); const names = entries.map(([key]) => key); const placeholders = entries.map((_, index) => `$${index + 1}`); const result = await query(`INSERT INTO ${table} (${names.join(', ')}) VALUES (${placeholders.join(', ')}) RETURNING *`, entries.map(([, value]) => value)); return result.rows[0]; }
async function ensureSignupTables() { await query(`CREATE TABLE IF NOT EXISTS organization_details (organization_id TEXT PRIMARY KEY, organization_type TEXT NOT NULL, address TEXT NOT NULL, phone TEXT NOT NULL, website TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`); await query(`CREATE TABLE IF NOT EXISTS organization_signup_requests (id BIGSERIAL PRIMARY KEY, organization_id TEXT NOT NULL, admin_user_id TEXT NOT NULL, details JSONB NOT NULL, status TEXT NOT NULL DEFAULT 'pending', requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), reviewed_at TIMESTAMPTZ, reviewed_by TEXT)`); }

router.post('/signup', async (req, res, next) => {
  try {
    const parsed = signupSchema.safeParse(req.body); if (!parsed.success) return res.status(400).json({ error: 'Enter all required organization and administrator details.' });
    const data = parsed.data; const slug = data.organizationSlug.toLowerCase(); const email = data.adminEmail.toLowerCase();
    await ensureSignupTables();
    if ((await query('SELECT id FROM organizations WHERE lower(slug) = lower($1) LIMIT 1', [slug])).rows[0]) return res.status(409).json({ error: 'That organization address is already registered.' });
    if ((await query('SELECT id FROM users WHERE lower(email) = lower($1) LIMIT 1', [email])).rows[0]) return res.status(409).json({ error: 'That administrator email is already registered.' });
    const organization = await insertKnown('organizations', { slug, name: data.organizationName, organization_name: data.organizationName, status: 'pending' });
    const user = await insertKnown('users', { organization_id: organization.id, email, password_hash: await bcrypt.hash(data.password, 12), role: 'admin', first_name: data.adminFirstName, last_name: data.adminLastName, status: 'pending', mfa_enabled: false });
    await query('INSERT INTO organization_details (organization_id, organization_type, address, phone, website) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (organization_id) DO UPDATE SET organization_type = EXCLUDED.organization_type, address = EXCLUDED.address, phone = EXCLUDED.phone, website = EXCLUDED.website', [String(organization.id), data.organizationType, data.address, data.organizationPhone, data.website || null]);
    await query('INSERT INTO organization_signup_requests (organization_id, admin_user_id, details) VALUES ($1, $2, $3::jsonb)', [String(organization.id), String(user.id), JSON.stringify({ organizationType: data.organizationType, organizationName: data.organizationName, organizationSlug: slug, address: data.address, organizationPhone: data.organizationPhone, website: data.website || '', adminFirstName: data.adminFirstName, adminLastName: data.adminLastName, adminEmail: email })]);
    return res.status(202).json({ status: 'pending_approval', message: 'Registration submitted. A central administrator must approve it before login is enabled.' });
  } catch (error) { return next(error); }
});
export default router;
