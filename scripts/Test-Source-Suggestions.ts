import { randomUUID } from 'node:crypto';
import { del } from '@vercel/blob';
import { config } from 'dotenv';

config({ path: '.env.local', quiet: true });
const branch = 'ep-small-waterfall-bfwdylmo';
if (!process.env.DATABASE_URL || !process.env.DIRECT_URL || !process.env.BLOB_READ_WRITE_TOKEN ||
  !new URL(process.env.DATABASE_URL).hostname.startsWith(`${branch}-pooler.`) ||
  !new URL(process.env.DIRECT_URL).hostname.startsWith(`${branch}.`) ||
  new URL(process.env.DATABASE_URL).hostname !== process.env.VC_FICTIONAL_DB_HOST) {
  throw new Error('Source-suggestion test refuses to run outside the verified fictional branch and private store.');
}
process.env.VC_DOCUMENT_REVIEW_MODE = 'fictional';
const owner = `fictional-source-hints-owner-${randomUUID()}`;
const reviewer = `fictional-source-hints-reviewer-${randomUUID()}`;
process.env.VC_REVIEWER_CLERK_USER_IDS = reviewer;

const { db } = await import('../lib/db.ts');
const { saveEmail } = await import('../lib/journey.ts');
const { grantReadingReviewAccess, readingReviewDetails } = await import('../lib/human-reading-review.ts');
let blobPath: string | null = null;
try {
  const body = 'Subject: Fictional source exercise\n\nFICTIONAL TRAINING COPY\nCourt: Sample County Court\n' +
    'Judge: Example Person\nIssue date: 2026-11-23\nCondition: Attend a sample orientation.';
  const source = await saveEmail(owner, new File([body], 'fictional-source-hints.eml', { type: 'message/rfc822' }));
  blobPath = source.blobPath;
  await grantReadingReviewAccess(owner, source.id);
  const detail = await readingReviewDetails(reviewer, source.id);
  const suggestions = detail.sourceClaimSuggestions;
  if (suggestions.length !== 3 || suggestions[0].value !== 'Sample County Court' ||
    suggestions[1].value !== 'Example Person' || suggestions[2].value !== '2026-11-23' ||
    suggestions.some((item) => item.passage.startsWith('Condition:'))) {
    throw new Error('Reviewer detail did not preserve exact fictional source lines as unverified hints.');
  }
  console.log('PASS: a consented reviewer receives exact fictional source-line hints; the condition is not inferred as an issuer fact.');
} finally {
  const participant = await db().participant.findUnique({ where: { clerkUserId: owner } });
  if (participant) {
    await db().changeEvent.deleteMany({ where: { participantId: participant.id } });
    await db().sourceDocument.deleteMany({ where: { participantId: participant.id } });
    await db().participant.delete({ where: { id: participant.id } });
  }
  if (blobPath) await del(blobPath, { token: process.env.BLOB_READ_WRITE_TOKEN });
}
