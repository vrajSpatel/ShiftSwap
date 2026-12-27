import { defineConfig, devices } from '@playwright/test';

const port = 3100;

export default defineConfig({
  testDir: 'e2e',
  // The tests share one seeded database.
  workers: 1,
  use: { ...devices['Pixel 7'], baseURL: `http://localhost:${port}`, trace: 'retain-on-failure' },
  webServer: {
    command: 'npm run build && npm run setup && npm start',
    url: `http://localhost:${port}`,
    timeout: 120_000,
    env: {
      PORT: String(port),
      JWT_SECRET: 'test-secret',
      DATABASE_URL:
        process.env.TEST_DATABASE_URL ?? 'postgresql://shiftswap:shiftswap@localhost:5432/shiftswap_test',
    },
  },
});
