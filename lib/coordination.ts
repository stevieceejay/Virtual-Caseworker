import { randomUUID } from 'node:crypto';
import { db } from './db.ts';
import { JourneyError } from './error.ts';
import { createOrReplay, requireRequestId } from './request-id.ts';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function setPriorityGoal(userId: string, goalId: string) {
  if (typeof goalId !== 'string' || !uuid.test(goalId)) throw new JourneyError('Choose a valid goal.', 400);
  return db().$transaction(async (tx) => {
    const goal = await tx.goal.findFirst({ where: { id: goalId, state: 'ACTIVE', participant: { clerkUserId: userId } } });
    if (!goal) throw new JourneyError('Goal not found.', 404);
    await tx.goal.updateMany({ where: { participantId: goal.participantId, state: 'ACTIVE', isPriority: true }, data: { isPriority: false } });
    return tx.goal.update({ where: { id: goal.id }, data: { isPriority: true } });
  });
}

export async function linkGoalRequirement(userId: string, goalId: string, requirementId: string) {
  if (typeof goalId !== 'string' || !uuid.test(goalId) || typeof requirementId !== 'string' || !uuid.test(requirementId)) {
    throw new JourneyError('Choose a valid goal and document passage.', 400);
  }
  const participant = await db().participant.findUnique({ where: { clerkUserId: userId }, select: { id: true } });
  if (!participant) throw new JourneyError('Goal or requirement not found.', 404);
  const [goal, requirement] = await Promise.all([
    db().goal.findFirst({ where: { id: goalId, participantId: participant.id, state: 'ACTIVE' } }),
    db().requirement.findFirst({ where: { id: requirementId, participantId: participant.id }, include: { sourceDocument: true } }),
  ]);
  if (!goal || !requirement) throw new JourneyError('Goal or requirement not found.', 404);
  if (requirement.sourceDocument.state !== 'ACTIVE' || ['CORRECTED', 'SOURCE_REMOVED'].includes(requirement.status)) {
    throw new JourneyError('This source needs review or replacement before linking it to a goal.', 409);
  }
  return db().goalRequirement.upsert({
    where: { goalId_requirementId: { goalId, requirementId } },
    create: { goalId, requirementId }, update: {},
  });
}

export async function saveSharedProgress(userId: string, input: {
  wording?: unknown; value?: unknown; unit?: unknown; activityDate?: unknown; goalIds?: unknown;
}, rawRequestId: unknown = randomUUID()) {
  const wording = typeof input.wording === 'string' ? input.wording.trim() : '';
  const unit = typeof input.unit === 'string' ? input.unit.trim() : '';
  const goalIds = Array.isArray(input.goalIds) ? input.goalIds : [];
  if (wording.length < 3 || wording.length > 300 || unit.length < 1 || unit.length > 40 ||
      typeof input.value !== 'number' || !Number.isFinite(input.value) || input.value < 0 || input.value > 999999 ||
      typeof input.activityDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(input.activityDate) ||
      goalIds.length < 1 || goalIds.length > 5 || !goalIds.every((id) => typeof id === 'string' && uuid.test(id)) ||
      new Set(goalIds).size !== goalIds.length) {
    throw new JourneyError('Enter an activity, amount, unit, date, and one to five distinct goals.', 400);
  }
  const activityDate = new Date(`${input.activityDate}T12:00:00.000Z`);
  if (Number.isNaN(activityDate.getTime()) || activityDate.toISOString().slice(0, 10) !== input.activityDate ||
      input.activityDate > new Date().toISOString().slice(0, 10)) throw new JourneyError('Choose a valid activity date that is not in the future.', 400);
  const requestId = requireRequestId(rawRequestId);
  const participant = await db().participant.findUnique({ where: { clerkUserId: userId }, select: { id: true } });
  if (!participant) throw new JourneyError('Save a goal before recording progress.', 409);
  const goals = await db().goal.findMany({ where: { id: { in: goalIds }, participantId: participant.id, state: 'ACTIVE' }, select: { id: true } });
  if (goals.length !== goalIds.length) throw new JourneyError('One of the selected goals is unavailable.', 404);
  return createOrReplay({
    findExisting: () => db().profileEntry.findUnique({
      where: { participantId_requestId: { participantId: participant.id, requestId } }, include: { goalLinks: true },
    }),
    matches: (existing) => existing.kind === 'SELF_REPORTED_PROGRESS' && existing.state === 'ACTIVE' &&
      existing.wording === wording && Number(existing.value) === input.value && existing.unit === unit &&
      existing.activityDate?.toISOString().slice(0, 10) === input.activityDate &&
      existing.goalLinks.length === goalIds.length && existing.goalLinks.every((link) => goalIds.includes(link.goalId)),
    create: () => db().profileEntry.create({
      data: { participantId: participant.id, requestId, kind: 'SELF_REPORTED_PROGRESS', wording,
        value: input.value as number, unit, activityDate,
        goalLinks: { create: goalIds.map((goalId) => ({ goalId })) } },
      include: { goalLinks: true },
    }),
  });
}
