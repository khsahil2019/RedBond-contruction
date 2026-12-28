import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const PROJECT_ROOT = path.resolve(__dirname, '../..');

dotenv.config({ path: path.join(PROJECT_ROOT, '.env') });

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd: process.env.NODE_ENV === 'production',
  port: Number(process.env.PORT || 8080),
  cookieSecure: process.env.COOKIE_SECURE === 'true',
  sessionSecret: process.env.SESSION_SECRET || '',
  pg: {
    host: process.env.PGHOST || '127.0.0.1',
    port: Number(process.env.PGPORT || 5432),
    database: process.env.PGDATABASE || 'redbond_cms',
    user: process.env.PGUSER || 'sahilkhan',
    password: process.env.PGPASSWORD || undefined,
  },
  seed: {
    superAdminEmail: process.env.SEED_SUPER_ADMIN_EMAIL || 'admin@redbondengineers.local',
    superAdminPassword: process.env.SEED_SUPER_ADMIN_PASSWORD || 'Redbond@Admin2026!',
    editorEmail: process.env.SEED_EDITOR_EMAIL || 'editor@redbondengineers.local',
    editorPassword: process.env.SEED_EDITOR_PASSWORD || 'Redbond@Editor2026!',
  },
};

if (!env.sessionSecret || env.sessionSecret.length < 32) {
  throw new Error('SESSION_SECRET in .env must be configured and at least 32 characters long.');
}

export default env;
