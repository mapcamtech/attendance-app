import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { query } from '../db.js';
import { authenticate, signAccessToken } from '../auth.js';

const router = Router();

const loginSchema = z.object({
  organizationSlug: z.string().min(2).max(120),
  email: z.string().email(),
  password: z.string().min(1),
});

router.post('/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid login request' });
  }

  const { organizationSlug, email, password } = parsed.data;
  const result = await query(
    `SELECT u.id, u.organization_id, u.email, u.password_hash, u.role, u.first_name, u.last_name
     FROM users u
     JOIN organizations o ON o.id = u.organization_id
     WHERE o.slug = $1 AND lower(u.email) = lower($2)
       AND u.status = 'active' AND o.status = 'active'
     LIMIT 1`,
    [organizationSlug, email]
  );

  const user = result.rows[0];
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }

  const token = signAccessToken(user);
  return res.json({
    accessToken: token,
    tokenType: 'Bearer',
    user: {
      id: user.id,
      organizationId: user.organization_id,
      email: user.email,
      role: user.role,
      firstName: user.first_name,
      lastName: user.last_name,
    },
  });
});

router.get('/me', authenticate, async (req, res) => {
  const result = await query(
    `SELECT id, organization_id, email, role, first_name, last_name, status
     FROM users WHERE id = $1 AND organization_id = $2`,
    [req.auth.sub, req.auth.organizationId]
  );

  const user = result.rows[0];
  if (!user || user.status !== 'active') {
    return res.status(401).json({ error: 'User is no longer active' });
  }

  return res.json({
    id: user.id,
    organizationId: user.organization_id,
    email: user.email,
    role: user.role,
    firstName: user.first_name,
    lastName: user.last_name,
  });
});

export default router;
