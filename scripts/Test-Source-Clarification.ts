import { randomUUID } from 'node:crypto';
import { del } from '@vercel/blob';
import { config } from 'dotenv';

config({ path: '.env.local', quiet: true });
const expectedHost = 'ep-small-waterfall-bfwdylmo';
if (!process.env.DATABASE_URL || !process.env.DIRECT_URL ||
    !new URL(process.env.DATABASE_URL).hostname.startsWith(`${expectedHost}-pooler.`) ||
    !new URL(process.env.DIRECT_URL).hostname.startsWith(`${expectedHost}.`) ||
    !process.env.BLOB_READ_WRITE_TOKEN) {
  throw new Error('Source clarification check refuses to run outside the isolated fictional-data branch and private store.');
}

const { db } = await import('../lib/db.ts');
const { approvePlan, confirmRequirement, draftPlan, emailTextFor, saveEmail, saveGoal, selectRequirement, stateFor } = await import('../lib/journey.ts');
const { flagSourceForClarification } = await import('../lib/transitions.ts');
const owner = `fictional-source-flag-${randomUUID()}`;
const stranger = `fictional-stranger-${randomUUID()}`;
const blobPaths: string[] = [];

async function expectStatus(action: () => Promise<unknown>, status: number) {
  try { await action(); }
  catch (error) {
    if (typeof error === 'object' && error !== null && 'status' in error && error.status === status) return;
    throw error;
  }
  throw new Error(`Expected fictional request to fail with status ${status}.`);
}

try {
  const firstWords = 'Attend a fictional check-in every Friday at ten.';
  const first = await saveEmail(owner, new File([`Subject: Fictional scan reading\n\n${firstWords}`], 'fictional-uncorrected-reading.eml', { type: 'message/rfc822' }));
  if (first.blobPath) blobPaths.push(first.blobPath);
  await expectStatus(() => flagSourceForClarification(stranger, first.id, 'Unrelated account'), 404);
  await expectStatus(() => flagSourceForClarification(owner, first.id, 'x'.repeat(501)), 400);
  const flagged = await flagSourceForClarification(owner, first.id, 'The file text missed a line.');
  if (!flagged.clarificationRequestedAt || flagged.clarificationNote !== 'The file text missed a line.') {
    throw new Error('Fictional source issue was not saved exactly.');
  }
  const replay = await flagSourceForClarification(owner, first.id, 'The file text missed a line.');
  if (replay.clarificationRequestedAt?.getTime() !== flagged.clarificationRequestedAt.getTime()) {
    throw new Error('Repeating the fictional source flag changed its original time.');
  }
  const pending = await selectRequirement(owner, first.id, firstWords);
  if (pending.status !== 'NEEDS_CLARIFICATION') throw new Error('New passage from flagged source became reviewable.');
  await expectStatus(() => confirmRequirement(owner, pending.id), 409);
  const ownState = await stateFor(owner);
  if (!ownState.documents.find((item) => item.id === first.id)?.clarificationRequestedAt) {
    throw new Error('Fictional source flag was not visible after reload.');
  }

  const secondWords = 'Bring a fictional attendance form to orientation.';
  const second = await saveEmail(owner, new File([`Subject: Fictional orientation\n\n${secondWords}`], 'fictional-confirmed-source.eml', { type: 'message/rfc822' }));
  if (second.blobPath) blobPaths.push(second.blobPath);
  const goal = await saveGoal(owner, 'Complete fictional orientation');
  const requirement = await selectRequirement(owner, second.id, secondWords);
  await confirmRequirement(owner, requirement.id);
  const draft = await draftPlan(owner, goal.id, requirement.id);
  await approvePlan(owner, draft.id, [`Review the uploaded fictional notice: ${secondWords}`]);
  await flagSourceForClarification(owner, second.id, 'I cannot read the date.');
  const after = await stateFor(owner);
  if (after.requirements.find((item) => item.id === requirement.id)?.status !== 'NEEDS_CLARIFICATION' ||
      after.plans.find((item) => item.id === draft.id)?.status !== 'NEEDS_REVIEW') {
    throw new Error('Flagging a fictional source did not invalidate its confirmed passage and approved plan.');
  }
  await expectStatus(() => confirmRequirement(owner, requirement.id), 409);
  await expectStatus(() => draftPlan(owner, goal.id, requirement.id), 409);
  const original = await emailTextFor(owner, second.id);
  if (!original.text.includes(secondWords) || !original.needsClarification) {
    throw new Error('Flagging the fictional source lost its original text or clarification status.');
  }
  console.log('PASS: fictional source flags persist; new and confirmed passages need clarification; affected approved plan needs review; account isolation and original text remain intact.');
} finally {
  const participant = await db().participant.findUnique({ where: { clerkUserId: owner } });
  if (participant) {
    await db().planRequirement.deleteMany({ where: { planVersion: { participantId: participant.id } } });
    await db().planGoal.deleteMany({ where: { planVersion: { participantId: participant.id } } });
    await db().planVersion.deleteMany({ where: { participantId: participant.id } });
    await db().requirement.deleteMany({ where: { participantId: participant.id } });
    await db().sourceDocument.deleteMany({ where: { participantId: participant.id } });
    await db().goal.deleteMany({ where: { participantId: participant.id } });
    await db().participant.delete({ where: { id: participant.id } });
  }
  for (const path of blobPaths) await del(path, { token: process.env.BLOB_READ_WRITE_TOKEN });
}
