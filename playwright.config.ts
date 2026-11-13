import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  use: { baseURL: 'http://localhost:5173' },
  webServer: { command: 'npm run dev', url: 'http://localhost:5173', reuseExistingServer: true, timeout: 120_000 },
  projects: [
    { name: '390x844', use: { viewport: { width: 390, height: 844 }, hasTouch: true } },
    { name: '360x740', use: { viewport: { width: 360, height: 740 }, hasTouch: true } },
  ],
});
