import { db } from './db.ts';
import { currentJournalEntries, type JournalEntry } from './deletion-journal.ts';
import { purgeExpiredGoals } from './goal-trash.ts';
import { purgeExpiredDocuments } from './transitions.ts';

export async function replayDeletions(entries: JournalEntry[], now = new Date()) {
  const current = currentJournalEntries(entries);
  if (!current.length) throw new Error('Empty independent journal cannot authorize a restore.');
  let trashed = 0;
  let purged = 0;
  for (const entry of current) {
    if (entry.action === 'restored') {
      const record = entry.kind === 'goal'
        ? await db().goal.findUnique({ where: { id: entry.entityId } })
        : await db().sourceDocument.findUnique({ where: { id: entry.entityId } });
      if (!record || record.participantId !== entry.participantId || record.state !== 'ACTIVE') {
        throw new Error(`Restored ${entry.kind}:${entry.entityId} needs manual reconciliation before cutover.`);
      }
      continue;
    }
    const deadline = entry.action === 'purged' ? new Date(0) : new Date(entry.purgeAfter ?? '');
    if (!Number.isFinite(deadline.getTime())) throw new Error(`Missing Trash deadline for ${entry.kind}:${entry.entityId}.`);
    if (entry.kind === 'goal') {
      await db().$transaction(async (tx) => {
        const goal = await tx.goal.findUnique({ where: { id: entry.entityId } });
        if (!goal || goal.participantId !== entry.participantId) throw new Error('Goal missing or owner changed in restored data.');
        if (goal.state === 'PURGED') {
          if (entry.action !== 'purged' || goal.title || goal.pathType ||
              (goal.pathAnswers && typeof goal.pathAnswers === 'object' && Object.keys(goal.pathAnswers).length)) {
            throw new Error('Goal state conflicts with the independent journal.');
          }
          return;
        }
        await tx.goal.update({ where: { id: goal.id }, data: {
          state: 'TRASH', isPriority: false, deletedAt: new Date(entry.occurredAt), purgeAfter: deadline,
        } });
        const links = await tx.planGoal.findMany({ where: { goalId: goal.id }, select: { planVersionId: true } });
        await tx.planVersion.updateMany({ where: { id: { in: links.map((row) => row.planVersionId) },
          status: { in: ['APPROVED', 'DRAFT'] } }, data: { status: 'NEEDS_REVIEW' } });
      });
    } else {
      await db().$transaction(async (tx) => {
        const source = await tx.sourceDocument.findUnique({ where: { id: entry.entityId } });
        if (!source || source.participantId !== entry.participantId) throw new Error('Source missing or owner changed in restored data.');
        if (source.state === 'PURGED') {
          if (entry.action !== 'purged' || source.filename || source.blobPath) {
            throw new Error('Source state conflicts with the independent journal.');
          }
          return;
        }
        await tx.sourceDocument.update({ where: { id: source.id }, data: {
          state: 'TRASH', deletedAt: new Date(entry.occurredAt), purgeAfter: deadline,
        } });
        const requirements = await tx.requirement.findMany({ where: { sourceDocumentId: source.id }, select: { id: true } });
        await tx.requirement.updateMany({ where: { sourceDocumentId: source.id, status: { not: 'CORRECTED' } },
          data: { status: 'SOURCE_REMOVED', participantReviewedAt: null } });
        const links = await tx.planRequirement.findMany({ where: { requirementId: { in: requirements.map((row) => row.id) } },
          select: { planVersionId: true } });
        await tx.planVersion.updateMany({ where: { id: { in: links.map((row) => row.planVersionId) },
          status: { in: ['APPROVED', 'DRAFT'] } }, data: { status: 'NEEDS_REVIEW' } });
      });
    }
    if (deadline <= now) purged++;
    else trashed++;
  }
  // Existing purge functions redact derived plan content and remove Blob bytes.
  // Both purgers can edit the same plan JSON. Run them in order so each
  // redaction is applied to the previous result instead of racing it.
  const goalsRemoved = await purgeExpiredGoals(now);
  const sourcesRemoved = await purgeExpiredDocuments(now);
  return { journalEntries: current.length, trashed, dueForPurge: purged, goalsRemoved, sourcesRemoved };
}
