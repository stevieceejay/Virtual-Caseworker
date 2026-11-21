import { list } from '@vercel/blob';
import { config } from 'dotenv';
import { auditOrphanDocuments } from '../lib/orphan-audit.ts';

config({ path: '.env.local', quiet: true });

const expectedHost = 'ep-small-waterfall-bfwdylmo';
const databaseUrl = process.env.DATABASE_URL;
const directUrl = process.env.DIRECT_URL;
const token = process.env.BLOB_READ_WRITE_TOKEN;
if (!databaseUrl || !directUrl || !token ||
    !new URL(databaseUrl).hostname.startsWith(`${expectedHost}-pooler.`) ||
    !new URL(directUrl).hostname.startsWith(`${expectedHost}.`)) {
  throw new Error('Orphan audit refuses to run without the isolated fictional-data branch and Blob credentials.');
}

const { db } = await import('../lib/db.ts');
const result = await auditOrphanDocuments({
  listPage: (cursor) => list({ cursor, limit: 1000, token }),
  referencedPaths: async (paths) => {
    const rows = await db().sourceDocument.findMany({
      where: { blobPath: { in: paths } },
      select: { blobPath: true },
    });
    return new Set(rows.flatMap(({ blobPath }) => blobPath ? [blobPath] : []));
  },
  now: new Date(),
  minimumAgeMs: 24 * 60 * 60 * 1000,
});

console.log(`Read-only orphan audit: ${result.scanned} Blob items scanned, ${result.eligible} older app documents checked, ${result.candidates.length} possible orphans.`);
for (const path of result.candidates) console.log(`Candidate for review: ${path}`);
console.log('No files were deleted. A candidate needs a second check before any removal.');
