import { del, list } from '@vercel/blob';
import { config } from 'dotenv';
import { db } from '../lib/db.ts';

config({ path: '.env.local', quiet: true });
const url = process.env.DATABASE_URL;
const token = process.env.BLOB_READ_WRITE_TOKEN;
if (!url || !token || !process.env.VC_FICTIONAL_DB_HOST ||
    new URL(url).hostname !== process.env.VC_FICTIONAL_DB_HOST) {
  throw new Error('Cleanup requires the verified fictional database and private Blob store.');
}
const prefix = 'fictional-coordination-';
const people = await db().participant.findMany({ where: { clerkUserId: { startsWith: prefix } },
  select: { id: true, clerkUserId: true } });
if (people.length !== 1 || !/^fictional-coordination-[0-9a-f-]{36}$/i.test(people[0].clerkUserId)) {
  throw new Error('Expected exactly one recognizable fictional coordination fixture; nothing was removed.');
}
const participantId = people[0].id;
const sources = await db().sourceDocument.findMany({ where: { participantId }, select: { blobPath: true } });
const blobPaths = sources.map((source) => source.blobPath).filter((path): path is string => Boolean(path));
const expectedPath = new RegExp(`^${participantId}/[0-9a-f-]{36}\\.eml$`, 'i');
if (blobPaths.some((path) => !expectedPath.test(path))) {
  throw new Error('A fictional source has an unexpected Blob path; nothing was removed.');
}
if (blobPaths.length) await del(blobPaths, { token });
await db().planRequirement.deleteMany({ where: { planVersion: { participantId } } });
await db().planGoal.deleteMany({ where: { planVersion: { participantId } } });
await db().planVersion.deleteMany({ where: { participantId } });
await db().profileEntryGoal.deleteMany({ where: { profileEntry: { participantId } } });
await db().goalRequirement.deleteMany({ where: { goal: { participantId } } });
await db().profileEntry.deleteMany({ where: { participantId } });
await db().requirement.deleteMany({ where: { participantId } });
await db().sourceDocument.deleteMany({ where: { participantId } });
await db().goal.deleteMany({ where: { participantId } });
await db().changeEvent.deleteMany({ where: { participantId } });
await db().intakeAnswer.deleteMany({ where: { participantId } });
await db().participant.delete({ where: { id: participantId } });
const remaining = await db().participant.count({ where: { clerkUserId: { startsWith: prefix } } });
const blobs = await list({ prefix: `${participantId}/`, token, limit: 1000 });
if (remaining || blobs.blobs.some((blob) => blobPaths.includes(blob.pathname))) {
  throw new Error('Fictional fixture cleanup requires follow-up verification.');
}
console.log(`PASS: removed one fictional coordination fixture and ${blobPaths.length} linked private files; no matching database or Blob entries remain.`);
