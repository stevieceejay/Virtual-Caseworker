import { PrismaNeon } from '@prisma/adapter-neon';
import { PrismaClient } from '../generated/prisma/client.ts';

let client: PrismaClient | undefined;

export function db(): PrismaClient {
  if (!client) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) throw new Error('Database is not configured.');
    client = new PrismaClient({
      adapter: new PrismaNeon({ connectionString }),
      transactionOptions: { maxWait: 10_000, timeout: 15_000 },
    });
  }
  return client;
}
