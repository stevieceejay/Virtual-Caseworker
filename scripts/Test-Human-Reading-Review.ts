import { randomUUID } from 'node:crypto';
import { del } from '@vercel/blob';
import { config } from 'dotenv';

config({ path: '.env.local', quiet: true });
const branch = 'ep-small-waterfall-bfwdylmo';
if (!process.env.DATABASE_URL || !process.env.DIRECT_URL || !process.env.BLOB_READ_WRITE_TOKEN ||
  !new URL(process.env.DATABASE_URL).hostname.startsWith(`${branch}-pooler.`) ||
  !new URL(process.env.DIRECT_URL).hostname.startsWith(`${branch}.`) ||
  new URL(process.env.DATABASE_URL).hostname !== process.env.VC_FICTIONAL_DB_HOST) {
  throw new Error('Reading-review check refuses to run outside the verified fictional branch and private store.');
}
process.env.VC_DOCUMENT_REVIEW_MODE = 'fictional';
const owner = `fictional-reading-owner-${randomUUID()}`;
const reviewer = `fictional-reading-reviewer-${randomUUID()}`;
const stranger = `fictional-reading-stranger-${randomUUID()}`;
process.env.VC_REVIEWER_CLERK_USER_IDS = `${owner},${reviewer}`;

const { db } = await import('../lib/db.ts');
const { saveEmail, saveGoal, selectRequirement, confirmRequirement, draftPlan, approvePlan, emailTextFor, stateFor } = await import('../lib/journey.ts');
const { flagSourceForClarification } = await import('../lib/transitions.ts');
const { readingReviewQueue, readingReviewDetails, decideReadingReview, grantReadingReviewAccess, revokeReadingReviewAccess } = await import('../lib/human-reading-review.ts');
const paths: string[] = [];

async function expectStatus(action: () => Promise<unknown>, status: number) {
  try { await action(); } catch (error) {
    if (typeof error === 'object' && error && 'status' in error && error.status === status) return;
    throw error;
  }
  throw new Error(`Expected fictional check to return status ${status}.`);
}

try {
  const words = 'Attend the fictional orientation on Friday and bring the sample form.';
  const first = await saveEmail(owner, new File([`Subject: Fictional notice\n\n${words}`], 'fictional-reading.eml', { type: 'message/rfc822' }));
  if (first.blobPath) paths.push(first.blobPath);
  if (first.readingReviewStatus !== 'HUMAN_REVIEW_PENDING') throw new Error('No reviewed example should leave the reading pending.');
  const goal = await saveGoal(owner, 'Attend fictional orientation');
  const requirement = await selectRequirement(owner, first.id, words);
  if (requirement.status !== 'NEEDS_CLARIFICATION') throw new Error('Pending reading became participant-confirmable.');
  await expectStatus(() => confirmRequirement(owner, requirement.id), 409);
  await expectStatus(() => draftPlan(owner, goal.id, requirement.id), 409);
  await expectStatus(() => readingReviewQueue(stranger), 403);
  if ((await readingReviewQueue(reviewer)).documents.some((item) => item.id === first.id)) {
    throw new Error('The source appeared to staff before participant permission.');
  }
  await expectStatus(() => grantReadingReviewAccess(stranger, first.id), 404);
  await grantReadingReviewAccess(owner, first.id);
  const queue = await readingReviewQueue(reviewer);
  if (!queue.documents.some((item) => item.id === first.id)) throw new Error('Pending source is absent from review queue.');
  await revokeReadingReviewAccess(owner, first.id);
  if ((await readingReviewQueue(reviewer)).documents.some((item) => item.id === first.id)) {
    throw new Error('Revoked access left the file in the reviewer queue.');
  }
  await grantReadingReviewAccess(owner, first.id);
  if ((await readingReviewQueue(owner)).documents.some((item) => item.id === first.id)) throw new Error('Reviewer could review their own document.');
  await expectStatus(() => readingReviewDetails(owner, first.id), 404);
  const detail = await readingReviewDetails(reviewer, first.id);
  if (!detail.extractedText.includes(words)) throw new Error('Reviewer could not see the proposed source reading.');
  await expectStatus(() => decideReadingReview(reviewer, first.id, 'CONFIRM_READING', words, 'no'), 400);
  const reviewed = await decideReadingReview(reviewer, first.id, 'CONFIRM_READING', words, 'Words match original fictional file.');
  if (reviewed.readingReviewStatus !== 'HUMAN_REVIEWED') throw new Error('Reading was not reviewed.');
  const afterReview = await stateFor(owner);
  if (afterReview.requirements.find((item) => item.id === requirement.id)?.status !== 'AWAITING_PARTICIPANT_REVIEW') {
    throw new Error('Human review did not return the passage to participant review.');
  }
  await confirmRequirement(owner, requirement.id);
  const draft = await draftPlan(owner, goal.id, requirement.id);
  await approvePlan(owner, draft.id, [`Review the fictional notice: ${words}`]);
  await flagSourceForClarification(owner, first.id, 'The copy may have a missing line.');
  const flagged = await stateFor(owner);
  if (flagged.plans.find((item) => item.id === draft.id)?.status !== 'NEEDS_REVIEW' ||
    flagged.documents.find((item) => item.id === first.id)?.readingReviewStatus !== 'HUMAN_REVIEW_PENDING') {
    throw new Error('A participant issue did not reopen human reading and plan review.');
  }
  await expectStatus(() => readingReviewDetails(reviewer, first.id), 404);
  await grantReadingReviewAccess(owner, first.id);
  await decideReadingReview(reviewer, first.id, 'REQUEST_CLEARER_COPY', '', 'The fictional copy has a disputed missing line.');
  await expectStatus(() => confirmRequirement(owner, requirement.id), 409);
  const original = await emailTextFor(owner, first.id);
  if (!original.text.includes(words) || !original.needsClarification) throw new Error('Rejected review lost the original or unblocked it.');
  console.log('PASS: fictional unfamiliar source needs authorized human review, participant re-review, and new plan approval; rejected reading and participant dispute remain blocked; original is intact.');
} finally {
  const participant = await db().participant.findUnique({ where: { clerkUserId: owner } });
  if (participant) {
    await db().planRequirement.deleteMany({ where: { planVersion: { participantId: participant.id } } });
    await db().planGoal.deleteMany({ where: { planVersion: { participantId: participant.id } } });
    await db().planVersion.deleteMany({ where: { participantId: participant.id } });
    await db().goalRequirement.deleteMany({ where: { goal: { participantId: participant.id } } });
    await db().requirement.deleteMany({ where: { participantId: participant.id } });
    await db().changeEvent.deleteMany({ where: { participantId: participant.id } });
    await db().sourceDocument.deleteMany({ where: { participantId: participant.id } });
    await db().goal.deleteMany({ where: { participantId: participant.id } });
    await db().participant.delete({ where: { id: participant.id } });
  }
  for (const path of paths) await del(path, { token: process.env.BLOB_READ_WRITE_TOKEN });
}
