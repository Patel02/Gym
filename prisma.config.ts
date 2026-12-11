import { config as loadEnv } from 'dotenv';
import { defineConfig, env } from '@prisma/config';

loadEnv({ path: '.env.local' });
loadEnv();

export default defineConfig({
  schema: './prisma/schema.prisma',
  datasource: {
    url: process.env.DIRECT_URL?.trim() || env('DATABASE_URL'),
  },
});
