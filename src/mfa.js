import crypto from 'node:crypto';
import QRCode from 'qrcode';
import { authenticator } from 'otplib';
import { config } from './config.js';

authenticator.options = { step: 30, window: 1 };

function encryptionKey() {
  return crypto.createHash('sha256').update(config.mfaEncryptionKey).digest();
}

export function encryptMfaSecret(secret) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`;
}

export function decryptMfaSecret(value) {
  const [, ivValue, tagValue, encryptedValue] = value.split(':');
  const decipher = crypto.createDecipheriv('aes-256-gcm', encryptionKey(), Buffer.from(ivValue, 'base64'));
  decipher.setAuthTag(Buffer.from(tagValue, 'base64'));
  return Buffer.concat([
    decipher.update(Buffer.from(encryptedValue, 'base64')),
    decipher.final(),
  ]).toString('utf8');
}

export function generateMfaSecret(email) {
  const secret = authenticator.generateSecret();
  const otpauthUrl = authenticator.keyuri(email, 'Ghana Attendance', secret);
  return { secret, otpauthUrl };
}

export async function qrCodeDataUrl(otpauthUrl) {
  return QRCode.toDataURL(otpauthUrl, { errorCorrectionLevel: 'M' });
}

export function verifyMfaCode(code, secret) {
  return authenticator.check(String(code), secret);
}
