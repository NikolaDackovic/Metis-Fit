import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests of the main flows (admin + member app + API together). They expect a running
 * local stack with DEV login (see README in this folder); CI starts one from an empty database.
 * One worker: the tests share one database and the dev accounts.
 */
export default defineConfig({
  testDir: './tests',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    ...devices['Desktop Chrome'],
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
});
