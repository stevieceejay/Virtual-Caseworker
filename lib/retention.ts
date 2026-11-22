import { db } from './db.ts';
import { purgeExpiredGoals } from './goal-trash.ts';
import { purgeExpiredDocuments } from './transitions.ts';

export async function runRetention(now = new Date()) {
  const documents = await purgeExpiredDocuments(now);
  const goals = await purgeExpiredGoals(now);
  const changeEvents = await db().changeEvent.deleteMany({ where: { expiresAt: { lte: now } } });
  return { documents, goals, expiredChangeEvents: changeEvents.count };
}
