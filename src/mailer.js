import nodemailer from 'nodemailer';
import { config } from './config.js';

export async function sendPasswordResetEmail({ to, token }) {
  if (!config.smtpPassword) throw new Error('SMTP password is not configured');
  const transporter = nodemailer.createTransport({ host: config.smtpHost, port: config.smtpPort, secure: config.smtpPort === 465, auth: { user: config.smtpUser, pass: config.smtpPassword } });
  const resetUrl = `${config.appBaseUrl}/reset-password?token=${encodeURIComponent(token)}&email=${encodeURIComponent(to)}`;
  await transporter.sendMail({ from: `Ghana Attendance <${config.smtpUser}>`, to, subject: 'Reset your Ghana Attendance password', text: `Use this link within 30 minutes to reset your password:\n\n${resetUrl}\n\nIf you did not request this, you can ignore this email.`, html: `<p>Use the button below within 30 minutes to reset your Ghana Attendance password.</p><p><a href="${resetUrl}">Reset password</a></p><p>If you did not request this, you can ignore this email.</p>` });
}
