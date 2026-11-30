import {defineConfig} from '@playwright/test';

// Offline smoke tests against the synthetic browser fixture (npm run build:fixture).
export default defineConfig({
  testDir: 'tests',
  testMatch: 'fixture.spec.ts',
  workers: 2,
  use: {
    baseURL: 'http://127.0.0.1:4174/Food-Trade-Navigator/',
    launchOptions: {executablePath: process.env.CHROMIUM_PATH},
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'npx vite preview --outDir dist-fixture --host 127.0.0.1 --port 4174 --strictPort',
    url: 'http://127.0.0.1:4174/Food-Trade-Navigator/',
    reuseExistingServer: !process.env.CI,
  },
});
