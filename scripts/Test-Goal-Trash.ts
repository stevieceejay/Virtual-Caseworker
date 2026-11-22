import { randomUUID } from 'node:crypto';
import { del } from '@vercel/blob';
import { config } from 'dotenv';

config({ path: '.env.local', quiet: true });
const expectedHost = 'ep-small-waterfall-bfwdylmo';
if (!process.env.DATABASE_URL || !process.env.DIRECT_URL ||
    !new URL(process.env.DATABASE_URL).hostname.startsWith(`${expectedHost}-pooler.`) ||
    !new URL(process.env.DIRECT_URL).hostname.startsWith(`${expectedHost}.`)) {
  throw new Error('Goal Trash check refuses to run outside the isolated fictional-data branch.');
}

const { db } = await import('../lib/db.ts');
const { approvePlan, confirmRequirement, draftPlan, saveEmail, saveGoal, selectRequirement, stateFor } = await import('../lib/journey.ts');
const { saveSharedProgress, setPriorityGoal } = await import('../lib/coordination.ts');
const { purgeExpiredGoals, restoreGoal, trashGoal } = await import('../lib/goal-trash.ts');
const owner = `fictional-goal-trash-${randomUUID()}`;
const other = `fictional-other-${randomUUID()}`;
const blobPaths: string[] = [];

async function rejects(action: () => Promise<unknown>, status: number) {
  try { await action(); } catch (error) {
    if (error && typeof error === 'object' && 'status' in error && error.status === status) return;
    throw error;
  }
  throw new Error(`Expected ${status} rejection.`);
}

try {
  const education = await saveGoal(owner, 'Earn a fictional diploma');
  const work = await saveGoal(owner, 'Prepare for fictional work');
  const outsideGoal = await saveGoal(other, 'Unrelated fictional goal');
  await setPriorityGoal(owner, education.id);
  const activity = await saveSharedProgress(owner, {
    wording: 'Practiced fictional reading', value: 3, unit: 'hours',
    activityDate: new Date().toISOString().slice(0, 10), goalIds: [education.id, work.id],
  });
  const passage = 'Attend a fictional diploma planning appointment on December 9, 2026.';
  const source = await saveEmail(owner, new File([`Subject: Fictional notice\n\n${passage}`], 'fictional-goal-trash.eml', { type: 'message/rfc822' }));
  blobPaths.push(source.blobPath!);
  const requirement = await selectRequirement(owner, source.id, passage);
  await confirmRequirement(owner, requirement.id);
  const draft = await draftPlan(owner, education.id, requirement.id);
  await approvePlan(owner, draft.id, [`Ask about ${education.title}`, `Review source: ${passage}`]);

  await rejects(() => trashGoal(other, education.id), 404);
  await rejects(() => trashGoal(owner, education.id, outsideGoal.id), 404);
  if (!(await stateFor(owner)).goals.find((goal) => goal.id === education.id)?.isPriority) {
    throw new Error('Rejected deletion changed the priority.');
  }
  await trashGoal(owner, education.id, work.id);
  if ((await trashGoal(owner, education.id)).id !== education.id) throw new Error('A repeated Trash request did not confirm the existing hold.');
  let state = await stateFor(owner);
  if (state.goals.length !== 1 || state.goals[0].id !== work.id || !state.goals[0].isPriority ||
      state.trashedGoals.length !== 1 || state.trashedGoals[0].id !== education.id ||
      state.progress.length !== 1 || state.progress[0].id !== activity.id ||
      state.plans.find((plan) => plan.id === draft.id)?.status !== 'NEEDS_REVIEW' ||
      state.documents.length !== 1 || state.requirements.find((row) => row.id === requirement.id)?.statement !== passage) {
    throw new Error('Goal Trash removed unrelated goals, progress, source, or left an affected plan active.');
  }
  if ((await stateFor(other)).trashedGoals.length || (await stateFor(other)).progress.length) {
    throw new Error('Another account saw the deleted goal or progress.');
  }
  await rejects(() => restoreGoal(other, education.id), 404);
  await restoreGoal(owner, education.id);
  state = await stateFor(owner);
  if (!state.goals.some((goal) => goal.id === education.id && !goal.isPriority) ||
      state.trashedGoals.length || state.plans.find((plan) => plan.id === draft.id)?.status !== 'NEEDS_REVIEW' ||
      !state.goals.find((goal) => goal.id === work.id)?.isPriority) {
    throw new Error('Restoration silently reactivated the old plan or priority.');
  }
  await rejects(() => restoreGoal(owner, education.id), 409);
  await trashGoal(owner, education.id);
  await db().goal.update({ where: { id: education.id }, data: { purgeAfter: new Date(Date.now() - 1000) } });
  await rejects(() => restoreGoal(owner, education.id), 409);
  if (await purgeExpiredGoals() !== 1) throw new Error('Expired goal was not purged.');
  const stored = await db().goal.findUnique({ where: { id: education.id } });
  state = await stateFor(owner);
  const plan = state.plans.find((row) => row.id === draft.id);
  if (stored?.state !== 'PURGED' || stored.title !== null || state.trashedGoals.length ||
      state.goals.some((goal) => goal.id === education.id) ||
      state.progress.length !== 1 || state.progress[0].id !== activity.id ||
      state.progress[0].goalIds.includes(education.id) || !state.progress[0].goalIds.includes(work.id) ||
      plan?.status !== 'NEEDS_REVIEW' || JSON.stringify(plan.content).includes(education.title!) ||
      !JSON.stringify(plan.content).includes('[Goal wording removed after deletion]') ||
      state.documents.length !== 1 || state.requirements.find((row) => row.id === requirement.id)?.statement !== passage) {
    throw new Error('Purge left goal wording or removed linked development work and source records.');
  }
  await rejects(() => restoreGoal(owner, education.id), 409);
  const events = await db().changeEvent.findMany({ where: { participantId: education.participantId, entityId: education.id } });
  if (!events.some((event) => event.action === 'trashed') || !events.some((event) => event.action === 'restored') ||
      !events.some((event) => event.action === 'purged') ||
      JSON.stringify(events).includes(education.title!)) throw new Error('Content-free goal change history is missing or contains deleted wording.');
  console.log('PASS: priority goal Trash preserved shared progress, unrelated goal, and source; affected plan needed review.');
  console.log('PASS: restoration kept old plan inactive; expired goal purge redacted derived wording, retained progress, and blocked another restore.');
} finally {
  for (const user of [owner, other]) {
    const participant = await db().participant.findUnique({ where: { clerkUserId: user } });
    if (!participant) continue;
    await db().planRequirement.deleteMany({ where: { planVersion: { participantId: participant.id } } });
    await db().planGoal.deleteMany({ where: { planVersion: { participantId: participant.id } } });
    await db().planVersion.deleteMany({ where: { participantId: participant.id } });
    await db().profileEntry.deleteMany({ where: { participantId: participant.id } });
    await db().requirement.deleteMany({ where: { participantId: participant.id } });
    await db().sourceDocument.deleteMany({ where: { participantId: participant.id } });
    await db().goal.deleteMany({ where: { participantId: participant.id } });
    await db().changeEvent.deleteMany({ where: { participantId: participant.id } });
    await db().participant.deleteMany({ where: { id: participant.id } });
  }
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    for (const path of blobPaths) await del(path, { token: process.env.BLOB_READ_WRITE_TOKEN });
  }
}
