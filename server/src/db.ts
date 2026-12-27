import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, type Prisma } from './generated/client.ts';

export const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
  // Give queued claims time to get a connection when many arrive at once.
  transactionOptions: { maxWait: 10_000, timeout: 10_000 },
});

export type Tx = Prisma.TransactionClient;
