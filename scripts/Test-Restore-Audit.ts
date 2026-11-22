import { randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { writeFile, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { config } from 'dotenv';
import { db } from '../lib/db.ts';
import { purgeExpiredGoals } from '../lib/goal-trash.ts';
import { purgeExpiredDocuments } from '../lib/transitions.ts';

config({ path: '.env.local', quiet: true });
const expectedHost = process.env.VC_FICTIONAL_DB_HOST;
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl || !expectedHost || new URL(databaseUrl).hostname !== expectedHost) {
  throw new Error('Restore rehearsal refuses to run outside the isolated fictional branch.');
}
const run = promisify(execFile);
const participant = await db().participant.create({ data: { clerkUserId: `fictional-restore-${randomUUID()}` } });
const filename = join(tmpdir(), `vc-restore-manifest-${randomUUID()}.json`);
try {
  const expiredAt = new Date(Date.now() - 1000);
  const goal = await db().goal.create({ data: { participantId: participant.id,
    title: 'Fictional old goal', state: 'TRASH', deletedAt: new Date(Date.now() - 31 * 86400000), purgeAfter: expiredAt } });
  const source = await db().sourceDocument.create({ data: { participantId: participant.id,
    filename: 'fictional-old.eml', state: 'TRASH', deletedAt: new Date(Date.now() - 31 * 86400000), purgeAfter: expiredAt } });
  if (await purgeExpiredGoals() < 1 || await purgeExpiredDocuments() < 1) {
    throw new Error('Fictional goal and source purge did not run.');
  }
  const script = 'scripts/Audit-Restored-Data.ts';
  const exported = await run(process.execPath, [script, 'export']);
  const manifest = JSON.parse(exported.stdout) as { deletions: { id: string }[] };
  const selected = manifest.deletions.filter((item) => item.id === goal.id || item.id === source.id);
  if (selected.length !== 2) throw new Error('Export omitted fictional deletion records.');
  await writeFile(filename, JSON.stringify({ deletions: selected }));
  await run(process.execPath, [script, 'audit', filename]);
  await db().goal.update({ where: { id: goal.id }, data: { state: 'ACTIVE', title: 'Fictional old goal' } });
  await db().sourceDocument.update({ where: { id: source.id }, data: { state: 'ACTIVE', filename: 'fictional-old.eml', blobPath: `${participant.id}/${randomUUID()}.eml` } });
  let failed = false;
  try { await run(process.execPath, [script, 'audit', filename]); }
  catch (error) {
    failed = /Restore audit failed/.test(String(error));
  }
  if (!failed) throw new Error('Audit did not catch simulated restored content.');
  await db().goal.update({ where: { id: goal.id }, data: { state: 'PURGED', title: null } });
  await db().sourceDocument.update({ where: { id: source.id }, data: { state: 'PURGED', filename: null, blobPath: null } });
  await run(process.execPath, [script, 'audit', filename]);
  console.log('PASS: fictional manifest export; audit catches restored goal and document content; clean records pass.');
} finally {
  await unlink(filename).catch(() => undefined);
  await db().changeEvent.deleteMany({ where: { participantId: participant.id } });
  await db().sourceDocument.deleteMany({ where: { participantId: participant.id } });
  await db().goal.deleteMany({ where: { participantId: participant.id } });
  await db().participant.delete({ where: { id: participant.id } });
}
