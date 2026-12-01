import tls from 'node:tls';
import { config } from './config.js';

function clean(value) { return String(value).replace(/[\\r\\n]/g, ''); }
function waitForResponse(socket, expected) { return new Promise((resolve, reject) => { let buffer = ''; const onData = (chunk) => { buffer += chunk.toString(); const lines = buffer.split('\\r\\n'); buffer = lines.pop() || ''; for (const line of lines) { if (/^\\d{3} /.test(line)) { socket.off('data', onData); const code = Number(line.slice(0, 3)); if (!expected.includes(code)) reject(new Error(`SMTP response ${code}`)); else resolve(code); return; } } }; socket.on('data', onData); socket.once('error', reject); }); }
function command(socket, text, expected) { socket.write(`${text}\\r\\n`); return waitForResponse(socket, expected); }
function close(socket) { try { socket.end(); } catch {} }

export async function sendPasswordResetEmail({ to, token }) {
  if (!config.smtpPassword) throw new Error('SMTP password is not configured');
  const recipient = clean(to); const sender = clean(config.smtpUser); const ehloHost = config.appBaseUrl.replace('https://', '').replace('http://', ''); const resetUrl = `${config.appBaseUrl}/reset-password?token=${encodeURIComponent(token)}&email=${encodeURIComponent(recipient)}`; const socket = tls.connect({ host: config.smtpHost, port: config.smtpPort, servername: config.smtpHost, rejectUnauthorized: true });
  try {
    await waitForResponse(socket, [220]); await command(socket, `EHLO ${ehloHost}`, [250]); await command(socket, 'AUTH LOGIN', [334]); await command(socket, Buffer.from(sender).toString('base64'), [334]); await command(socket, Buffer.from(config.smtpPassword).toString('base64'), [235]); await command(socket, `MAIL FROM:<${sender}>`, [250]); await command(socket, `RCPT TO:<${recipient}>`, [250, 251]); await command(socket, 'DATA', [354]); const lines = [`From: Ghana Attendance <${sender}>`, `To: ${recipient}`, 'Subject: Reset your Ghana Attendance password', 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=UTF-8', '', 'Use this link within 30 minutes to reset your password:', '', resetUrl, '', 'If you did not request this, you can ignore this email.']; const message = lines.map((line) => line.startsWith('.') ? `.${line}` : line).join('\\r\\n'); socket.write(`${message}\\r\\n.\\r\\n`); await waitForResponse(socket, [250]); await command(socket, 'QUIT', [221]);
  } finally { close(socket); }
}
