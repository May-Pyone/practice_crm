import 'dotenv/config';

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function optional(name: string): string | undefined {
  return process.env[name]?.trim() || undefined;
}

function booleanValue(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined) return fallback;
  return value.toLowerCase() === 'true';
}

const smtpHost = optional('SMTP_HOST');
const smtpUser = optional('SMTP_USER');
const smtpPassword = optional('SMTP_PASSWORD');

export const env = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: Number(process.env.PORT ?? 3000),
  databaseUrl: required('DATABASE_URL'),
  frontendOrigin: process.env.FRONTEND_ORIGIN ?? 'http://localhost:5173',
  jwtSecret: required('JWT_SECRET'),
  smtp: {
    host: smtpHost,
    port: Number(process.env.SMTP_PORT ?? 465),
    secure: booleanValue(process.env.SMTP_SECURE, true),
    user: smtpUser,
    password: smtpPassword,
    from: optional('SMTP_FROM') ?? smtpUser,
    enabled: Boolean(smtpHost && smtpUser && smtpPassword),
  }
};
