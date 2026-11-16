import dotenv from 'dotenv';
import path from 'path';

dotenv.config();

function requireEnv(key: string): string {
  const value = process.env[key];
  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}

const unsafeProductionSecretPatterns = [
  /your-super-secret/i,
  /change[-_ ]?in[-_ ]?production/i,
  /change[-_ ]?me/i,
  /placeholder/i,
  /demo/i,
];

export function validateJwtSecret(nodeEnv: string, secret: string): string {
  if (!secret) {
    throw new Error('Missing required environment variable: JWT_SECRET');
  }

  if (nodeEnv === 'production') {
    const normalized = secret.trim().toLowerCase();
    const unsafe = secret.length < 32
      || normalized === 'secret'
      || normalized === 'default'
      || unsafeProductionSecretPatterns.some((pattern) => pattern.test(secret));

    if (unsafe) {
      throw new Error('Unsafe JWT_SECRET for production. Configure a unique secret with at least 32 characters.');
    }
  }

  return secret;
}

const nodeEnv = process.env.NODE_ENV || 'development';
const jwtSecret = validateJwtSecret(nodeEnv, requireEnv('JWT_SECRET'));
const frontendUrls = (process.env.FRONTEND_URL || 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);
if (frontendUrls.length === 0 || frontendUrls.includes('*')) {
  throw new Error('FRONTEND_URL must contain one or more explicit origins; wildcard origins are not allowed');
}
const storageDriver = (process.env.STORAGE_DRIVER || (nodeEnv === 'production' ? 'supabase' : 'local')).trim().toLowerCase();
if (storageDriver !== 'local' && storageDriver !== 'supabase') {
  throw new Error('STORAGE_DRIVER must be either local or supabase');
}
const supabaseUrl = process.env.SUPABASE_URL?.trim();
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const supabaseStorageBucket = process.env.SUPABASE_STORAGE_BUCKET?.trim();
if (storageDriver === 'supabase' && (!supabaseUrl || !supabaseServiceRoleKey || !supabaseStorageBucket)) {
  throw new Error('Supabase storage requires SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, and SUPABASE_STORAGE_BUCKET');
}
if (storageDriver === 'supabase') {
  let parsedSupabaseUrl: URL;
  try {
    parsedSupabaseUrl = new URL(supabaseUrl!);
  } catch {
    throw new Error('SUPABASE_URL must be a valid URL');
  }
  if (parsedSupabaseUrl.protocol !== 'https:' && nodeEnv === 'production') {
    throw new Error('SUPABASE_URL must use HTTPS in production');
  }
}

export const env = {
  port: parseInt(process.env.PORT || '3001', 10),
  nodeEnv,
  databaseUrl: requireEnv('DATABASE_URL'),
  jwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  frontendUrls,
  uploadDir: path.resolve(process.env.UPLOAD_DIR || './uploads'),
  maxFileSize: parseInt(process.env.MAX_FILE_SIZE || '5242880', 10),
  storageDriver,
  supabaseUrl,
  supabaseServiceRoleKey,
  supabaseStorageBucket,
  isDev: nodeEnv === 'development',
};
