import { config as loadEnv } from 'dotenv';
import { defineConfig } from '@prisma/config';

loadEnv({ path: '.env.local' });
loadEnv();

export default defineConfig({
  schema: './prisma/schema.prisma',
  datasource: {
    // `prisma generate` (run on npm install) needs no database, so a missing
    // URL must not break installs. Migrations still fail loudly without one.
    url: process.env.DIRECT_URL?.trim() || process.env.DATABASE_URL?.trim() || '',
  },
});
