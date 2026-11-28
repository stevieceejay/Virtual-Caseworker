import { db } from './db.ts';
import { purgeExpiredGoals } from './goal-trash.ts';
import { purgeExpiredDocuments } from './transitions.ts';
import { prepareDeletionJournal, publishDeletionJournal } from './deletion-journal.ts';

export async function runRetention(now = new Date()) {
  if (process.env.VC_JOURNAL_ENABLED !== 'true') throw new Error('Independent deletion journal is required before cleanup.');
  await publishDeletionJournal();
  const documents = await purgeExpiredDocuments(now, (participantId, id) =>
    prepareDeletionJournal(participantId, 'source', id, 'purged'));
  const goals = await purgeExpiredGoals(now, (participantId, id) =>
    prepareDeletionJournal(participantId, 'goal', id, 'purged'));
  await publishDeletionJournal();
  const changeEvents = await db().changeEvent.deleteMany({ where: { expiresAt: { lte: now } } });
  return { documents, goals, expiredChangeEvents: changeEvents.count };
}
