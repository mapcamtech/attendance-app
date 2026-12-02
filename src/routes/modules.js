import express from 'express';
import { query } from '../db.js';
import { authenticate } from '../auth.js';

const router = express.Router();
const allowedModules = new Set(['people', 'shifts', 'hr-payroll', 'sms-alerts', 'branding', 'admin-profile']);
let schemaPromise;

function organizationId(req) {
  return String(req.auth?.organizationId || 'legacy');
}

function validateModule(req, res, next) {
  if (!allowedModules.has(req.params.module)) return res.status(400).json({ error: 'Unsupported module' });
  return next();
}

async function ensureSchema() {
  if (!schemaPromise) {
    schemaPromise = query(`
      CREATE TABLE IF NOT EXISTS module_documents (
        id BIGSERIAL PRIMARY KEY,
        organization_id TEXT NOT NULL,
        module TEXT NOT NULL,
        data JSONB NOT NULL DEFAULT '{}'::jsonb,
        updated_by TEXT,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (organization_id, module)
      )
    `);
  }
  return schemaPromise;
}

router.use(authenticate, validateModule);

router.get('/:module', async (req, res, next) => {
  try {
    await ensureSchema();
    const result = await query('SELECT data, updated_at FROM module_documents WHERE organization_id = $1 AND module = $2', [organizationId(req), req.params.module]);
    if (!result.rows[0]) return res.json({ module: req.params.module, data: null });
    return res.json({ module: req.params.module, data: result.rows[0].data, updatedAt: result.rows[0].updated_at });
  } catch (error) { return next(error); }
});

router.put('/:module', async (req, res, next) => {
  try {
    await ensureSchema();
    const data = req.body?.data;
    if (data === undefined) return res.status(400).json({ error: 'data is required' });
    const result = await query(`
      INSERT INTO module_documents (organization_id, module, data, updated_by)
      VALUES ($1, $2, $3::jsonb, $4)
      ON CONFLICT (organization_id, module)
      DO UPDATE SET data = EXCLUDED.data, updated_by = EXCLUDED.updated_by, updated_at = NOW()
      RETURNING data, updated_at
    `, [organizationId(req), req.params.module, JSON.stringify(data), String(req.auth?.sub || '')]);
    return res.json({ module: req.params.module, data: result.rows[0].data, updatedAt: result.rows[0].updated_at });
  } catch (error) { return next(error); }
});

export default router;
