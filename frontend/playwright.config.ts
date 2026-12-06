import { defineConfig } from '@playwright/test';

/**
 * End-to-end tests run against the real API and a real (development) database.
 * Start PostgreSQL and seed it first (npm run db:migrate && npm run db:seed), then: npm run e2e -w frontend
 * Set E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD to the seeded admin account.
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: { baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:5173', trace: 'off' },
  webServer: [
    { command: 'npm run dev -w backend', cwd: '..', url: 'http://127.0.0.1:4000/api/health', reuseExistingServer: true, timeout: 60_000 },
    { command: 'npm run dev', url: 'http://localhost:5173', reuseExistingServer: true, timeout: 60_000 },
  ],
});
