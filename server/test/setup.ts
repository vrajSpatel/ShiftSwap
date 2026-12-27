import { execSync } from 'node:child_process';
import type { TestProject } from 'vitest/node';

export default ({ config }: TestProject) => {
  execSync('npx prisma migrate deploy', { env: { ...process.env, ...config.env } });
};
