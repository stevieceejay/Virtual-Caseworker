import { randomUUID } from 'node:crypto';
import { del } from '@vercel/blob';
import { config } from 'dotenv';

config({ path: '.env.local', quiet: true });
const expectedHost = 'ep-small-waterfall-bfwdylmo';
if (!process.env.DATABASE_URL || !process.env.DIRECT_URL ||
    !new URL(process.env.DATABASE_URL).hostname.startsWith(`${expectedHost}-pooler.`) ||
    !new URL(process.env.DIRECT_URL).hostname.startsWith(`${expectedHost}.`)) {
  throw new Error('Coordination check refuses to run outside the isolated fictional-data branch.');
}

const { db } = await import('../lib/db.ts');
const { approvePlan, confirmRequirement, draftPlan, saveEmail, saveGoal, selectRequirement, stateFor } = await import('../lib/journey.ts');
const { linkGoalRequirement, saveSharedProgress, setPriorityGoal } = await import('../lib/coordination.ts');
const { replaceRequirement } = await import('../lib/transitions.ts');

const suffix = randomUUID();
const owner = `fictional-coordination-${suffix}`;
const stranger = `fictional-stranger-${suffix}`;
const blobPaths: string[] = [];
async function rejects(action: () => Promise<unknown>, status: number) {
  try { await action(); } catch (error) {
    if (error && typeof error === 'object' && 'status' in error && error.status === status) return;
    throw error;
  }
  throw new Error(`Expected ${status} rejection.`);
}

try {
  const goals: Awaited<ReturnType<typeof saveGoal>>[] = [];
  for (const title of ['Complete fictional probation steps', 'Earn a diploma', 'Get a driver license', 'Find work']) {
    goals.push(await saveGoal(owner, title));
  }
  await setPriorityGoal(owner, goals[1].id);
  await rejects(() => setPriorityGoal(stranger, goals[0].id), 404);
  await rejects(() => setPriorityGoal(owner, 'not-a-goal'), 400);
  const claims = [
    'Attend a fictional supervision check-in on December 5, 2026.',
    'You are enrolled in a fictional learning course beginning December 8, 2026.',
    'You are invited to a fictional job interview on December 9, 2026.',
  ];
  const requirements: Awaited<ReturnType<typeof confirmRequirement>>[] = [];
  for (let index = 0; index < claims.length; index++) {
    const source = await saveEmail(owner, new File([`Subject: Fictional notice ${index + 1}\n\n${claims[index]}`], `fictional-coordination-${index + 1}.eml`, { type: 'message/rfc822' }));
    blobPaths.push(source.blobPath!);
    const selected = await selectRequirement(owner, source.id, claims[index], randomUUID(),
      ['REQUIREMENT', 'ENROLLMENT', 'INVITATION'][index]);
    requirements.push(await confirmRequirement(owner, selected.id));
  }
  await linkGoalRequirement(owner, goals[0].id, requirements[0].id);
  await linkGoalRequirement(owner, goals[1].id, requirements[1].id);
  await linkGoalRequirement(owner, goals[3].id, requirements[2].id);
  await rejects(() => linkGoalRequirement(stranger, goals[0].id, requirements[0].id), 404);
  await rejects(() => linkGoalRequirement(owner, goals[0].id, ''), 400);

  const activityDate = new Date().toISOString().slice(0, 10);
  const activity = { wording: 'Studied fictional career reading material', value: 2, unit: 'hours', activityDate, goalIds: [goals[1].id, goals[3].id] };
  const activityRequestId = randomUUID();
  const progress = await saveSharedProgress(owner, activity, activityRequestId);
  if ((await saveSharedProgress(owner, activity, activityRequestId)).id !== progress.id) throw new Error('Progress retry duplicated the activity.');
  await rejects(() => saveSharedProgress(owner, { ...activity, value: 3 }, activityRequestId), 409);
  await rejects(() => saveSharedProgress(stranger, activity), 409);
  await rejects(() => saveSharedProgress(owner, { ...activity, goalIds: [goals[1].id, goals[1].id] }), 400);
  const draft = await draftPlan(owner, goals.map((goal) => goal.id), requirements.map((requirement) => requirement.id));
  if ((draft.content as { steps: string[] }).steps.length !== 7) throw new Error('Coordinated draft omitted a goal or documented passage.');
  await approvePlan(owner, draft.id, (draft.content as { steps: string[] }).steps);

  const state = await stateFor(owner);
  if (state.goals.length !== 4 || state.goals.filter((goal) => goal.isPriority).length !== 1 ||
      !state.goals.find((goal) => goal.id === goals[1].id)?.isPriority) throw new Error('Four goals or selected priority did not reopen.');
  if (state.goals.find((goal) => goal.id === goals[2].id)?.requirementIds.length !== 0) throw new Error('License goal gained an invented requirement.');
  if (state.progress.length !== 1 || state.progress[0].id !== progress.id ||
      state.progress[0].goalIds.length !== 2 || state.progress[0].evidenceStatus !== 'SELF_REPORTED') {
    throw new Error('Shared progress duplicated or gained an unsupported status.');
  }
  const plan = state.plans.find((entry) => entry.id === draft.id);
  if (plan?.status !== 'APPROVED' || plan.goalIds.length !== 4 || plan.requirements.length !== 3) {
    throw new Error('Approved plan did not reopen with every goal and source.');
  }
  if (state.requirements.some((entry) => !entry.goalIds.length) ||
      state.requirements.some((entry) => entry.status !== 'PARTICIPANT_CONFIRMED')) {
    throw new Error('Source-linked requirements lost their review status or goal link.');
  }
  if (state.requirements.find((entry) => entry.id === requirements[1].id)?.claimKind !== 'ENROLLMENT' ||
      state.requirements.find((entry) => entry.id === requirements[2].id)?.claimKind !== 'INVITATION' ||
      !(plan.content as { steps: string[] }).steps.some((step) => step.includes('enrollment notice (not completion)')) ||
      !(plan.content as { steps: string[] }).steps.some((step) => step.includes('invitation (not employment)'))) {
    throw new Error('Enrollment or invitation was upgraded to a formal obligation or outcome.');
  }
  const other = await stateFor(stranger);
  if (other.goals.length || other.progress.length || other.plans.length) throw new Error('Another account could see the coordinated record.');
  await replaceRequirement(owner, requirements[1].id, null);
  if ((await stateFor(owner)).plans.find((entry) => entry.id === draft.id)?.status !== 'NEEDS_REVIEW') {
    throw new Error('Correcting a linked source left the approved plan active.');
  }
  console.log('PASS: four fictional goals, one priority, three source-linked passages, one shared self-reported activity, and one approved coordinated plan reopened accurately.');
  console.log('PASS: missing license source stayed unknown; cross-account requests failed; retries did not duplicate; correcting a linked source required plan review.');
} finally {
  for (const user of [owner, stranger]) {
    const participant = await db().participant.findUnique({ where: { clerkUserId: user } });
    if (!participant) continue;
    await db().planRequirement.deleteMany({ where: { planVersion: { participantId: participant.id } } });
    await db().planGoal.deleteMany({ where: { planVersion: { participantId: participant.id } } });
    await db().planVersion.deleteMany({ where: { participantId: participant.id } });
    await db().profileEntry.deleteMany({ where: { participantId: participant.id } });
    await db().requirement.deleteMany({ where: { participantId: participant.id } });
    await db().sourceDocument.deleteMany({ where: { participantId: participant.id } });
    await db().goal.deleteMany({ where: { participantId: participant.id } });
    await db().participant.deleteMany({ where: { id: participant.id } });
  }
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    for (const path of blobPaths) await del(path, { token: process.env.BLOB_READ_WRITE_TOKEN });
  }
}
