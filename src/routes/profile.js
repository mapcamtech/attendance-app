import express from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { query } from '../db.js';
import { authenticate } from '../auth.js';

const router = express.Router();
const schema = z.object({ currentPassword: z.string().min(1), newPassword: z.string().min(8).max(200) });
router.post('/change-password', authenticate, async (req, res, next) => {
  try {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Enter your current password and a new password of at least 8 characters.' });
    const result = await query('SELECT password_hash FROM users WHERE id = $1 LIMIT 1', [req.auth.sub]);
    const user = result.rows[0];
    if (!user || !(await bcrypt.compare(parsed.data.currentPassword, user.password_hash))) return res.status(400).json({ error: 'The current password is incorrect.' });
    await query('UPDATE users SET password_hash = $1 WHERE id = $2', [await bcrypt.hash(parsed.data.newPassword, 12), req.auth.sub]);
    return res.json({ status: 'changed' });
  } catch (error) { return next(error); }
});
export default router;
