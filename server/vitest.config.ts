import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    env: {
      DATABASE_URL:
        process.env.TEST_DATABASE_URL ?? 'postgresql://shiftswap:shiftswap@localhost:5432/shiftswap_test',
      JWT_SECRET: 'test-secret',
    },
    globalSetup: './test/setup.ts',
    // The integration tests share one database.
    fileParallelism: false,
    coverage: { include: ['src/**'], exclude: ['src/generated/**', 'src/index.ts'] },
  },
});
