import 'dotenv/config';

const required = ['DATABASE_URL', 'JWT_SECRET'];
if (process.env.MFA_REQUIRED === 'true') required.push('MFA_ENCRYPTION_KEY');
for (const name of required) {
  if (!process.env[name]) throw new Error(`Missing required environment variable: ${name}`);
}

export const config = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 3000),
  databaseUrl: process.env.DATABASE_URL,
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '15m',
  mfaRequired: process.env.MFA_REQUIRED === 'true',
  mfaEncryptionKey: process.env.MFA_ENCRYPTION_KEY || '',
  corsOrigin: process.env.CORS_ORIGIN || false,
  appBaseUrl: process.env.APP_BASE_URL || 'https://attendance.mapcamtech.com',
  smtpHost: process.env.SMTP_HOST || 'smtp.hostinger.com',
  smtpPort: Number(process.env.SMTP_PORT || 465),
  smtpUser: process.env.SMTP_USER || 'noreply@mapcamtech.com',
  smtpPassword: process.env.SMTP_PASSWORD || '',
};
