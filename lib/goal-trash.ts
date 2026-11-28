import { db } from './db.ts';
import { JourneyError } from './error.ts';

const day = 24 * 60 * 60 * 1000;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const removedMarker = '[Goal wording removed after deletion]';

export async function trashGoal(userId: string, goalId: string, replacementPriorityId: unknown = null,
  journalEventId?: string) {
  if (!uuid.test(goalId) || (replacementPriorityId !== null &&
      (typeof replacementPriorityId !== 'string' || !uuid.test(replacementPriorityId)))) {
    throw new JourneyError('Choose a valid goal and replacement priority.', 400);
  }
  return db().$transaction(async (tx) => {
    const goal = await tx.goal.findFirst({ where: { id: goalId, participant: { clerkUserId: userId } } });
    if (!goal) throw new JourneyError('Goal not found.', 404);
    if (goal.state === 'TRASH') return { id: goal.id, purgeAfter: goal.purgeAfter, affectedPlanCount: 0 };
    if (goal.state !== 'ACTIVE') throw new JourneyError('This goal is no longer available to move to Trash.', 409);
    if (replacementPriorityId !== null) {
      if (!goal.isPriority || replacementPriorityId === goal.id) {
        throw new JourneyError('A replacement priority can be chosen only when deleting the current priority.', 400);
      }
      const replacement = await tx.goal.findFirst({ where: {
        id: replacementPriorityId, participantId: goal.participantId, state: 'ACTIVE',
      } });
      if (!replacement) throw new JourneyError('Replacement priority not found.', 404);
    }
    const now = new Date();
    const purgeAfter = new Date(now.getTime() + 30 * day);
    const changed = await tx.goal.updateMany({ where: { id: goal.id, state: 'ACTIVE' }, data: {
      state: 'TRASH', isPriority: false, deletedAt: now, purgeAfter,
    } });
    if (changed.count !== 1) throw new JourneyError('This goal changed. Reload before deleting it.', 409);
    if (replacementPriorityId !== null) await tx.goal.update({ where: { id: replacementPriorityId }, data: { isPriority: true } });
    const linkedPlans = await tx.planGoal.findMany({ where: { goalId: goal.id }, select: { planVersionId: true } });
    await tx.planVersion.updateMany({ where: {
      id: { in: linkedPlans.map((link) => link.planVersionId) }, status: { in: ['APPROVED', 'DRAFT'] },
    }, data: { status: 'NEEDS_REVIEW' } });
    await tx.changeEvent.create({ data: {
      ...(journalEventId ? { id: journalEventId } : {}),
      participantId: goal.participantId, entityKind: 'goal', entityId: goal.id,
      action: 'trashed', expiresAt: new Date(purgeAfter.getTime() + 90 * day),
    } });
    return { id: goal.id, purgeAfter, affectedPlanCount: linkedPlans.length };
  });
}

export async function restoreGoal(userId: string, goalId: string, journalEventId?: string) {
  if (!uuid.test(goalId)) throw new JourneyError('Choose a valid goal.', 400);
  return db().$transaction(async (tx) => {
    const goal = await tx.goal.findFirst({ where: { id: goalId, participant: { clerkUserId: userId } } });
    if (!goal) throw new JourneyError('Goal not found.', 404);
    const now = new Date();
    if (goal.state !== 'TRASH' || !goal.purgeAfter || goal.purgeAfter <= now) {
      throw new JourneyError('This goal is no longer restorable.', 409);
    }
    const changed = await tx.goal.updateMany({ where: { id: goal.id, state: 'TRASH', purgeAfter: { gt: now } }, data: {
      state: 'ACTIVE', isPriority: false, deletedAt: null, purgeAfter: null,
    } });
    if (changed.count !== 1) throw new JourneyError('This goal changed. Reload before restoring it.', 409);
    await tx.changeEvent.updateMany({ where: {
      participantId: goal.participantId, entityKind: 'goal', entityId: goal.id, action: 'trashed',
    }, data: { expiresAt: new Date(now.getTime() + 90 * day) } });
    await tx.changeEvent.create({ data: {
      ...(journalEventId ? { id: journalEventId } : {}),
      participantId: goal.participantId, entityKind: 'goal', entityId: goal.id,
      action: 'restored', expiresAt: new Date(now.getTime() + 90 * day),
    } });
    return { id: goal.id, isPriority: false };
  });
}

function redactDerivedContent(value: unknown, title: string): unknown {
  if (typeof value === 'string') return value.includes(title) ? removedMarker : value;
  if (Array.isArray(value)) return value.map((part) => redactDerivedContent(part, title));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, part]) => [key, redactDerivedContent(part, title)]));
  return value;
}

export async function purgeExpiredGoals(now = new Date(),
  prepare?: (participantId: string, id: string) => Promise<string | undefined>) {
  const expired = await db().goal.findMany({ where: { state: 'TRASH', purgeAfter: { lte: now } }, select: { id: true, participantId: true } });
  let count = 0;
  for (const { id, participantId } of expired) {
    const journalEventId = await prepare?.(participantId, id);
    const purged = await db().$transaction(async (tx) => {
      const goal = await tx.goal.findFirst({ where: { id, state: 'TRASH', purgeAfter: { lte: now } } });
      if (!goal) return false;
      const linkedPlans = await tx.planGoal.findMany({ where: { goalId: id }, select: { planVersionId: true } });
      const plans = await tx.planVersion.findMany({ where: { id: { in: linkedPlans.map((link) => link.planVersionId) } } });
      for (const plan of plans) {
        const content = redactDerivedContent(plan.content, goal.title ?? '') as object;
        await tx.planVersion.update({ where: { id: plan.id }, data: {
          status: 'NEEDS_REVIEW', content,
        } });
      }
      await tx.profileEntryGoal.deleteMany({ where: { goalId: id } });
      await tx.goalRequirement.deleteMany({ where: { goalId: id } });
      await tx.profileEntry.updateMany({ where: { goalId: id }, data: { goalId: null } });
      const changed = await tx.goal.updateMany({ where: { id, state: 'TRASH', purgeAfter: { lte: now } }, data: {
        state: 'PURGED', title: null, pathType: null, pathAnswers: {}, isPriority: false,
      } });
      if (changed.count !== 1) throw new JourneyError('This goal changed during removal. Retry cleanup.', 409);
      await tx.changeEvent.create({ data: {
        ...(journalEventId ? { id: journalEventId } : {}),
        participantId: goal.participantId, entityKind: 'goal', entityId: id,
        action: 'purged', expiresAt: new Date(Math.max(goal.purgeAfter!.getTime(), now.getTime()) + 90 * day),
      } });
      return true;
    });
    if (purged) count++;
  }
  return count;
}
