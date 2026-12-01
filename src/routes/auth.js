import crypto from 'node:crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { query } from '../db.js';
import { authenticate, authenticateMfaToken, signAccessToken, signScopedToken } from '../auth.js';
import { config } from '../config.js';
import { decryptMfaSecret, encryptMfaSecret, generateMfaSecret, qrCodeDataUrl, verifyMfaCode } from '../mfa.js';
import { sendPasswordResetEmail } from '../mailer.js';

const router = Router();
const sixDigitCode = z.preprocess((value) => { if (value === undefined || value === null) return undefined; const normalized = String(value).replace(/\\D/g, ''); return normalized || undefined; }, z.string().length(6).optional());
const publicUser = (user) => ({ id: user.id, organizationId: user.organization_id, email: user.email, role: user.role, firstName: user.first_name, lastName: user.last_name });

router.post('/login', async (req, res) => {
  const parsed = z.object({ organizationSlug: z.string().min(2).max(120), email: z.string().email(), password: z.string().min(1), mfaCode: sixDigitCode }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid login request' });
  const { organizationSlug, email, password, mfaCode } = parsed.data;
  const result = await query(`SELECT u.id, u.organization_id, u.email, u.password_hash, u.role, u.first_name, u.last_name, u.status, u.mfa_enabled, u.mfa_secret_encrypted FROM users u JOIN organizations o ON o.id = u.organization_id WHERE o.slug = $1 AND lower(u.email) = lower($2) AND u.status = 'active' AND o.status = 'active' LIMIT 1`, [organizationSlug, email]);
  const user = result.rows[0];
  if (!user || !(await bcrypt.compare(password, user.password_hash))) return res.status(401).json({ error: 'Invalid credentials' });
  if (config.mfaRequired && !user.mfa_enabled) return res.json({ mfaSetupRequired: true, setupToken: signScopedToken(user, 'mfa_setup'), user: publicUser(user) });
  if (user.mfa_enabled) { if (!mfaCode) return res.json({ mfaRequired: true, user: publicUser(user) }); if (!verifyMfaCode(mfaCode, decryptMfaSecret(user.mfa_secret_encrypted))) return res.status(401).json({ error: 'Invalid authenticator code' }); }
  return res.json({ accessToken: signAccessToken(user), tokenType: 'Bearer', user: publicUser(user) });
});

router.post('/forgot-password', async (req, res) => {
  const parsed = z.object({ organizationSlug: z.string().min(2).max(120), email: z.string().email() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Enter a valid organization slug and email address' });
  const userResult = await query(`SELECT u.id, u.email FROM users u JOIN organizations o ON o.id = u.organization_id WHERE o.slug = $1 AND lower(u.email) = lower($2) AND u.status = 'active' AND o.status = 'active' LIMIT 1`, [parsed.data.organizationSlug, parsed.data.email]);
  const user = userResult.rows[0];
  if (user) {
    const token = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    await query(`UPDATE password_reset_tokens SET used_at = now() WHERE user_id = $1 AND used_at IS NULL`, [user.id]);
    await query(`INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES ($1, $2, now() + interval '30 minutes')`, [user.id, tokenHash]);
    try { await sendPasswordResetEmail({ to: user.email, token }); } catch (error) { console.error('Password reset email failed', error); }
  }
  return res.status(202).json({ message: 'If an active account matches, a reset link will be sent shortly.' });
});

router.post('/reset-password', async (req, res) => {
  const parsed = z.object({ email: z.string().email(), token: z.string().min(20), newPassword: z.string().min(8).max(200), confirmPassword: z.string().min(8).max(200) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Use a valid reset link and a password with at least 8 characters' });
  const { email, token, newPassword, confirmPassword } = parsed.data;
  if (newPassword !== confirmPassword) return res.status(400).json({ error: 'New passwords do not match' });
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const result = await query(`SELECT pr.id, u.id AS user_id, u.organization_id FROM password_reset_tokens pr JOIN users u ON u.id = pr.user_id WHERE lower(u.email) = lower($1) AND pr.token_hash = $2 AND pr.used_at IS NULL AND pr.expires_at > now() AND u.status = 'active'`, [email, tokenHash]);
  const reset = result.rows[0];
  if (!reset) return res.status(400).json({ error: 'This reset link is invalid or has expired' });
  await query(`UPDATE users SET password_hash = $1, updated_at = now() WHERE id = $2`, [await bcrypt.hash(newPassword, 12), reset.user_id]);
  await query(`UPDATE password_reset_tokens SET used_at = now() WHERE id = $1`, [reset.id]);
  return res.json({ ok: true });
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
  const user = userResult.rows[0]; if (!user) return res.status(401).json({ error: 'User is no longer active' });
  const generated = generateMfaSecret(user.email); await query(`UPDATE users SET mfa_secret_encrypted = $1 WHERE id = $2`, [encryptMfaSecret(generated.secret), user.id]);
  return res.json({ setupToken: signScopedToken({ id: user.id, organization_id: req.auth.organizationId, role: req.auth.role, email: user.email }, 'mfa_confirm'), manualKey: generated.secret, qrCodeDataUrl: await qrCodeDataUrl(generated.otpauthUrl) });
});

router.post('/mfa/enable', authenticateMfaToken, async (req, res) => {
  const parsed = z.object({ code: sixDigitCode }).safeParse(req.body); if (!parsed.success || !parsed.data.code) return res.status(400).json({ error: 'A six-digit authenticator code is required' });
  const result = await query(`SELECT id, organization_id, email, role, first_name, last_name, mfa_secret_encrypted FROM users WHERE id = $1 AND status = 'active'`, [req.auth.sub]); const user = result.rows[0];
  if (!user || !user.mfa_secret_encrypted) return res.status(400).json({ error: 'MFA setup has not started' }); if (!verifyMfaCode(parsed.data.code, decryptMfaSecret(user.mfa_secret_encrypted))) return res.status(401).json({ error: 'Invalid authenticator code' });
  await query(`UPDATE users SET mfa_enabled = true, mfa_enrolled_at = now() WHERE id = $1`, [user.id]); return res.json({ accessToken: signAccessToken(user), tokenType: 'Bearer', user: publicUser(user) });
});

router.get('/me', authenticate, async (req, res) => {
  const result = await query(`SELECT id, organization_id, email, role, first_name, last_name, status FROM users WHERE id = $1 AND organization_id = $2`, [req.auth.sub, req.auth.organizationId]); const user = result.rows[0];
  if (!user || user.status !== 'active') return res.status(401).json({ error: 'User is no longer active' }); return res.json(publicUser(user));
});

export default router;
