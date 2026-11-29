import 'dotenv/config';
import { resolve } from 'node:path';
import { defineConfig } from 'playwright/test';

const databaseUrl = process.env.E2E_DATABASE_URL;
if (!databaseUrl) {
  throw new Error('Defina E2E_DATABASE_URL apontando para o banco local dacom_e2e.');
}

const parsed = new URL(databaseUrl);
if (!['localhost', '127.0.0.1'].includes(parsed.hostname) ||
    parsed.port !== '5433' || parsed.pathname !== '/dacom_e2e') {
  throw new Error('Seguranca: os testes so podem usar localhost:5433/dacom_e2e.');
}

if ((process.env.SESSION_SECRET ?? '').length < 32) {
  throw new Error('Preencha SESSION_SECRET em apps/api/.env (minimo 32 caracteres).');
}

// Prisma e a API precisam usar o mesmo banco isolado.
process.env.DATABASE_URL = databaseUrl;
const root = resolve(import.meta.dirname, '../..');

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.spec.ts',
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  reporter: [['list']],
  outputDir: './test-results/e2e',
  use: {
    baseURL: 'http://127.0.0.1:5174',
    browserName: 'chromium',
    headless: true,
    timezoneId: 'America/Sao_Paulo',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: [
    {
      command: 'corepack pnpm --filter api dev',
      cwd: root,
      url: 'http://127.0.0.1:3100/api/health',
      reuseExistingServer: false,
      timeout: 90_000,
      env: {
        ...process.env,
        DATABASE_URL: databaseUrl,
        PORT: '3100',
        APP_URL: 'http://127.0.0.1:5174',
        CORS_ORIGIN: 'http://127.0.0.1:5174',
      },
    },
    {
      command: 'corepack pnpm -C apps/web dev --host 127.0.0.1 --port 5174 --strictPort',
      cwd: root,
      url: 'http://127.0.0.1:5174/login',
      reuseExistingServer: false,
      timeout: 90_000,
      env: {
        ...process.env,
        VITE_ENABLE_MSW: 'false',
        VITE_API_URL: 'http://127.0.0.1:3100',
      },
    },
  ],
});
