import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  timeout: 45_000,
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL: 'http://127.0.0.1:4173',
    viewport: { width: 360, height: 800 },
    isMobile: true,
    hasTouch: true,
    trace: 'on-first-retry',
  },
  webServer: {
    command: 'npx tsx server.ts',
    url: 'http://127.0.0.1:4173/api/health',
    reuseExistingServer: !process.env.CI,
    timeout: 45_000,
    env: {
      ...process.env,
      PORT: '4173',
      NODE_ENV: 'production',
    },
  },
});
