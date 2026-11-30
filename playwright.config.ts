import {defineConfig} from '@playwright/test';

export default defineConfig({
  testDir: 'tests',
  testMatch: '*.spec.ts',
  testIgnore: 'fixture.spec.ts',
  workers: 2,
  use: {
    baseURL: 'http://127.0.0.1:4173/Food-Trade-Navigator/',
    launchOptions: {executablePath: process.env.CHROMIUM_PATH},
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 4173 --strictPort',
    url: 'http://127.0.0.1:4173/Food-Trade-Navigator/',
    reuseExistingServer: !process.env.CI,
  },
});
