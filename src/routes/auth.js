import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { query } from '../db.js';
import { authenticate, authenticateMfaToken, signAccessToken, signScopedToken } from '../auth.js';
import { config } from '../config.js';
import { decryptMfaSecret, encryptMfaSecret, generateMfaSecret, qrCodeDataUrl, verifyMfaCode } from '../mfa.js';

const router = Router();

const sixDigitCode = z.preprocess((value) => {
  if (value === undefined || value === null) return undefined;
  const normalized = String(value).replace(/\\D/g, '');
  return normalized || undefined;
}, z.string().length(6).optional());

const loginSchema = z.object({
  organizationSlug: z.string().min(2).max(120),
  email: z.string().email(),
  password: z.string().min(1),
  mfaCode: sixDigitCode,
});

function publicUser(user) {
  return { id: user.id, organizationId: user.organization_id, email: user.email, role: user.role, firstName: user.first_name, lastName: user.last_name };
}

router.post('/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid login request' });
  const { organizationSlug, email, password, mfaCode } = parsed.data;
  const result = await query(`SELECT u.id, u.organization_id, u.email, u.password_hash, u.role, u.first_name, u.last_name, u.status, u.mfa_enabled, u.mfa_secret_encrypted FROM users u JOIN organizations o ON o.id = u.organization_id WHERE o.slug = $1 AND lower(u.email) = lower($2) AND u.status = 'active' AND o.status = 'active' LIMIT 1`, [organizationSlug, email]);
  const user = result.rows[0];
  if (!user || !(await bcrypt.compare(password, user.password_hash))) return res.status(401).json({ error: 'Invalid credentials' });
  if (config.mfaRequired && !user.mfa_enabled) return res.json({ mfaSetupRequired: true, setupToken: signScopedToken(user, 'mfa_setup'), user: publicUser(user) });
  if (user.mfa_enabled) {
    if (!mfaCode) return res.json({ mfaRequired: true, user: publicUser(user) });
    if (!verifyMfaCode(mfaCode, decryptMfaSecret(user.mfa_secret_encrypted))) return res.status(401).json({ error: 'Invalid authenticator code' });
  }
  return res.json({ accessToken: signAccessToken(user), tokenType: 'Bearer', user: publicUser(user) });
});

router.post('/change-password', authenticate, async (req, res) => {
  const parsed = z.object({ currentPassword: z.string().min(1), newPassword: z.string().min(8).max(200), confirmPassword: z.string().min(8).max(200) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Use a new password with at least 8 characters' });
  const { currentPassword, newPassword, confirmPassword } = parsed.data;
  if (newPassword !== confirmPassword) return res.status(400).json({ error: 'New passwords do not match' });
  if (newPassword === currentPassword) return res.status(400).json({ error: 'Choose a different password' });
  const result = await query(`SELECT password_hash FROM users WHERE id = $1 AND organization_id = $2 AND status = 'active'`, [req.auth.sub, req.auth.organizationId]);
  const user = result.rows[0];
  if (!user || !(await bcrypt.compare(currentPassword, user.password_hash))) return res.status(401).json({ error: 'Current password is incorrect' });
  await query(`UPDATE users SET password_hash = $1, updated_at = now() WHERE id = $2 AND organization_id = $3`, [await bcrypt.hash(newPassword, 12), req.auth.sub, req.auth.organizationId]);
  return res.json({ ok: true });
});

router.post('/mfa/setup', authenticateMfaToken, async (req, res) => {
  const userResult = await query(`SELECT id, email FROM users WHERE id = $1 AND status = 'active'`, [req.auth.sub]);
  const user = userResult.rows[0];
  if (!user) return res.status(401).json({ error: 'User is no longer active' });
  const generated = generateMfaSecret(user.email);
  await query(`UPDATE users SET mfa_secret_encrypted = $1 WHERE id = $2`, [encryptMfaSecret(generated.secret), user.id]);
  return res.json({ setupToken: signScopedToken({ id: user.id, organization_id: req.auth.organizationId, role: req.auth.role, email: user.email }, 'mfa_confirm'), manualKey: generated.secret, qrCodeDataUrl: await qrCodeDataUrl(generated.otpauthUrl) });
});

router.post('/mfa/enable', authenticateMfaToken, async (req, res) => {
  const parsed = z.object({ code: sixDigitCode }).safeParse(req.body);
  if (!parsed.success || !parsed.data.code) return res.status(400).json({ error: 'A six-digit authenticator code is required' });
  const result = await query(`SELECT id, organization_id, email, role, first_name, last_name, mfa_secret_encrypted FROM users WHERE id = $1 AND status = 'active'`, [req.auth.sub]);
  const user = result.rows[0];
  if (!user || !user.mfa_secret_encrypted) return res.status(400).json({ error: 'MFA setup has not started' });
  if (!verifyMfaCode(parsed.data.code, decryptMfaSecret(user.mfa_secret_encrypted))) return res.status(401).json({ error: 'Invalid authenticator code' });
  await query(`UPDATE users SET mfa_enabled = true, mfa_enrolled_at = now() WHERE id = $1`, [user.id]);
  return res.json({ accessToken: signAccessToken(user), tokenType: 'Bearer', user: publicUser(user) });
});

router.get('/me', authenticate, async (req, res) => {
  const result = await query(`SELECT id, organization_id, email, role, first_name, last_name, status FROM users WHERE id = $1 AND organization_id = $2`, [req.auth.sub, req.auth.organizationId]);
  const user = result.rows[0];
  if (!user || user.status !== 'active') return res.status(401).json({ error: 'User is no longer active' });
  return res.json(publicUser(user));
});

export default router;
