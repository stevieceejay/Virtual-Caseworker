import { randomUUID } from 'node:crypto';
import { del } from '@vercel/blob';
import { config } from 'dotenv';

config({ path: '.env.local', quiet: true });
const branch = 'ep-small-waterfall-bfwdylmo';
if (!process.env.DATABASE_URL || !process.env.DIRECT_URL || !process.env.BLOB_READ_WRITE_TOKEN ||
  !new URL(process.env.DATABASE_URL).hostname.startsWith(`${branch}-pooler.`) ||
  !new URL(process.env.DIRECT_URL).hostname.startsWith(`${branch}.`) ||
  new URL(process.env.DATABASE_URL).hostname !== process.env.VC_FICTIONAL_DB_HOST) {
  throw new Error('Directory-check test refuses to run outside the verified fictional branch and private store.');
}
process.env.VC_DOCUMENT_REVIEW_MODE = 'fictional';
const owner = `fictional-directory-owner-${randomUUID()}`;
const reviewer = `fictional-directory-reviewer-${randomUUID()}`;
const stranger = `fictional-directory-stranger-${randomUUID()}`;
process.env.VC_REVIEWER_CLERK_USER_IDS = reviewer;

const { db } = await import('../lib/db.ts');
const { saveEmail, stateFor } = await import('../lib/journey.ts');
const { grantReadingReviewAccess, revokeReadingReviewAccess, decideReadingReview } = await import('../lib/human-reading-review.ts');
const { saveDirectoryCheck } = await import('../lib/directory-check.ts');
const { flagSourceForClarification, trashDocument, restoreDocument } = await import('../lib/transitions.ts');
const paths: string[] = [];

async function expectStatus(action: () => Promise<unknown>, status: number) {
  try { await action(); } catch (error) {
    if (typeof error === 'object' && error && 'status' in error && error.status === status) return;
    throw error;
  }
  throw new Error(`Expected fictional source check to return status ${status}.`);
}

try {
  const words = 'Attend the fictional orientation on Friday and bring the sample form.';
  const source = await saveEmail(owner, new File([`Subject: Fictional notice\n\n${words}`],
    'fictional-directory.eml', { type: 'message/rfc822' }));
  if (source.blobPath) paths.push(source.blobPath);
  const input = { directoryId: 'la-probation', claimedIssuer: 'Fictional probation office', claimedOfficial: '',
    documentDate: '2026-11-23', result: 'MATCH',
    note: 'The claimed office name matched a public directory; this record and its terms were not confirmed.' };
  await expectStatus(() => saveDirectoryCheck(stranger, source.id, input), 403);
  await expectStatus(() => saveDirectoryCheck(reviewer, source.id, input), 404);
  await grantReadingReviewAccess(owner, source.id);
  await expectStatus(() => saveDirectoryCheck(reviewer, source.id, { ...input, directoryId: 'https://example.invalid/fake' }), 400);
  const saved = await saveDirectoryCheck(reviewer, source.id, input);
  if (saved.directoryCheckResult !== 'MATCH' || !saved.directoryCheckedAt || saved.directoryReviewerId !== reviewer ||
    'issuerConfirmed' in saved) throw new Error('Directory worksheet was not saved with bounded status.');
  const visible = await stateFor(owner);
  if (visible.documents.find((item) => item.id === source.id)?.directoryCheckResult !== 'MATCH') {
    throw new Error('Participant cannot see the limited directory result.');
  }
  await revokeReadingReviewAccess(owner, source.id);
  await expectStatus(() => saveDirectoryCheck(reviewer, source.id, input), 404);
  await grantReadingReviewAccess(owner, source.id);
  await decideReadingReview(reviewer, source.id, 'CONFIRM_READING', words, 'Words match the unchanged fictional original.');
  await expectStatus(() => saveDirectoryCheck(reviewer, source.id, input), 404);
  await flagSourceForClarification(owner, source.id, 'The fictional copy may have a missing line.');
  const reopened = await stateFor(owner);
  if (reopened.documents.find((item) => item.id === source.id)?.directoryCheckResult !== null) {
    throw new Error('A disputed source retained a stale directory result.');
  }
  await grantReadingReviewAccess(owner, source.id);
  await saveDirectoryCheck(reviewer, source.id, input);
  await decideReadingReview(reviewer, source.id, 'REQUEST_CLEARER_COPY', '', 'The fictional copy has an unreadable issuer line.');
  if ((await stateFor(owner)).documents.find((item) => item.id === source.id)?.directoryCheckResult !== null) {
    throw new Error('A rejected reading retained a stale directory result.');
  }
  const later = await saveEmail(owner, new File(['Subject: Second fictional notice\n\nAttend the second fictional orientation on Monday.'],
    'fictional-directory-later.eml', { type: 'message/rfc822' }));
  if (later.blobPath) paths.push(later.blobPath);
  await grantReadingReviewAccess(owner, later.id);
  await saveDirectoryCheck(reviewer, later.id, input);
  process.env.VC_DOCUMENT_REVIEW_MODE = 'off';
  await flagSourceForClarification(owner, later.id, 'The claimed source may be incorrect.');
  if ((await stateFor(owner)).documents.find((item) => item.id === later.id)?.directoryCheckResult !== null) {
    throw new Error('A flagged source kept a stale check when review mode was off.');
  }
  process.env.VC_DOCUMENT_REVIEW_MODE = 'fictional';
  const restorable = await saveEmail(owner, new File(['Subject: Third fictional notice\n\nAttend the third fictional orientation on Tuesday.'],
    'fictional-directory-restore.eml', { type: 'message/rfc822' }));
  if (restorable.blobPath) paths.push(restorable.blobPath);
  await grantReadingReviewAccess(owner, restorable.id);
  await saveDirectoryCheck(reviewer, restorable.id, input);
  await trashDocument(owner, restorable.id);
  await restoreDocument(owner, restorable.id);
  if ((await stateFor(owner)).documents.find((item) => item.id === restorable.id)?.directoryCheckResult !== null) {
    throw new Error('Restored source retained an old directory result.');
  }
  console.log('PASS: fictional directory check is consented, reviewer-only, bounded to official links and limited status; revocation blocks access; dispute, rejection, disabled-mode flag, and Trash restore clear stale results.');
} finally {
  const participant = await db().participant.findUnique({ where: { clerkUserId: owner } });
  if (participant) {
    await db().changeEvent.deleteMany({ where: { participantId: participant.id } });
    await db().sourceDocument.deleteMany({ where: { participantId: participant.id } });
    await db().participant.delete({ where: { id: participant.id } });
  }
  for (const path of paths) await del(path, { token: process.env.BLOB_READ_WRITE_TOKEN });
}
