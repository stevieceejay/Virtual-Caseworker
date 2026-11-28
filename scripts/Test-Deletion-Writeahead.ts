import { randomUUID } from 'node:crypto';
import { del, list } from '@vercel/blob';
import { config } from 'dotenv';
import { db } from '../lib/db.ts';
import { currentJournalEntries, prepareUserDeletion, readDeletionJournal,
  syncDeletionAfterSave } from '../lib/deletion-journal.ts';
import { restoreGoal, trashGoal } from '../lib/goal-trash.ts';

config({ path: '.env.local', quiet: true });
const url = process.env.DATABASE_URL;
const token = process.env.BLOB_READ_WRITE_TOKEN;
if (!url || !token || !process.env.VC_FICTIONAL_DB_HOST ||
    new URL(url).hostname !== process.env.VC_FICTIONAL_DB_HOST) {
  throw new Error('Journal service check requires the verified fictional database and private Blob store.');
}
process.env.VC_JOURNAL_ENABLED = 'true';
const runId = randomUUID();
const owner = `fictional-writeahead-${runId}`;
const namespace = `fictional-${runId.replaceAll('-', '')}`;
process.env.VC_JOURNAL_NAMESPACE = namespace;
const prefix = `vc-deletion-journal/${namespace}/`;
let participantId: string | undefined;
let goalId: string | undefined;
let runError: unknown;
try {
  const participant = await db().participant.create({ data: { clerkUserId: owner } });
  participantId = participant.id;
  const goal = await db().goal.create({ data: { participantId, title: `Fictional goal ${runId}` } });
  goalId = goal.id;
  process.env.VC_JOURNAL_NAMESPACE = 'invalid!';
  try { await prepareUserDeletion(owner, 'goal', goal.id, 'trashed'); throw new Error('Invalid journal setup allowed a deletion.'); }
  catch (error) {
    if (!(error instanceof Error) || !/journal is not configured/.test(error.message)) throw error;
  }
  process.env.VC_JOURNAL_NAMESPACE = namespace;
  if ((await db().goal.findUnique({ where: { id: goal.id } }))?.state !== 'ACTIVE') {
    throw new Error('Pre-save journal failure changed the goal.');
  }
  const trashEventId = await prepareUserDeletion(owner, 'goal', goal.id, 'trashed');
  if (!trashEventId) throw new Error('Write-ahead marker was not created.');
  try { currentJournalEntries(await readDeletionJournal()); throw new Error('Unresolved marker was accepted.'); }
  catch (error) {
    if (!(error instanceof Error) || !/unresolved write-ahead marker/.test(error.message)) throw error;
  }
  const trashed = await trashGoal(owner, goal.id, null, trashEventId);
  if (!trashed.purgeAfter) throw new Error('Goal did not enter Trash.');
  try { currentJournalEntries(await readDeletionJournal()); throw new Error('Unpublished commit was accepted.'); }
  catch (error) {
    if (!(error instanceof Error) || !/unresolved write-ahead marker/.test(error.message)) throw error;
  }
  process.env.VC_JOURNAL_NAMESPACE = 'invalid!';
  try { await syncDeletionAfterSave(trashEventId); throw new Error('Journal publication failure was hidden.'); }
  catch (error) {
    if (!(error instanceof Error) || !/recovery record is pending/.test(error.message)) throw error;
  }
  process.env.VC_JOURNAL_NAMESPACE = namespace;
  try { currentJournalEntries(await readDeletionJournal()); throw new Error('Failed publication was accepted.'); }
  catch (error) {
    if (!(error instanceof Error) || !/unresolved write-ahead marker/.test(error.message)) throw error;
  }
  await syncDeletionAfterSave(trashEventId);
  if (currentJournalEntries(await readDeletionJournal())[0]?.action !== 'trashed') {
    throw new Error('Committed Trash event did not replace its marker.');
  }
  const restoreEventId = await prepareUserDeletion(owner, 'goal', goal.id, 'restored');
  if (!restoreEventId) throw new Error('Restore marker was not created.');
  await restoreGoal(owner, goal.id, restoreEventId);
  await syncDeletionAfterSave(restoreEventId);
  if (currentJournalEntries(await readDeletionJournal())[0]?.action !== 'restored') {
    throw new Error('Committed restore event did not replace its marker.');
  }
  console.log('PASS: fictional write-ahead marker blocks replay before commit publication; Trash and restore clear their markers.');
} catch (error) { runError = error; }

const cleanupErrors: string[] = [];
try {
  if (participantId) {
    await db().changeEvent.deleteMany({ where: { participantId } });
    if (goalId) await db().goal.deleteMany({ where: { id: goalId, participantId } });
    await db().participant.delete({ where: { id: participantId } });
  }
} catch (error) { cleanupErrors.push(`database: ${error instanceof Error ? error.message : 'unknown error'}`); }
try {
  const items = await list({ prefix, token, limit: 1000 });
  for (const item of items.blobs) await del(item.pathname, { token });
  if ((await list({ prefix, token, limit: 1 })).blobs.length) cleanupErrors.push('private journal files remain');
} catch (error) { cleanupErrors.push(`private files: ${error instanceof Error ? error.message : 'unknown error'}`); }
if (cleanupErrors.length) throw new Error(`Fictional journal cleanup failed: ${cleanupErrors.join('; ')}`);
if (runError) throw runError;
console.log('PASS: fictional write-ahead fixture and private journal files removed.');
