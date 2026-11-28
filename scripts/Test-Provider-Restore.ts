import { randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { setTimeout } from 'node:timers/promises';
import { promisify } from 'node:util';
import { del, get, list, put } from '@vercel/blob';
import { config } from 'dotenv';
import { PrismaNeon } from '@prisma/adapter-neon';
import { PrismaClient } from '../generated/prisma/client.ts';
import { db } from '../lib/db.ts';
import { publishDeletionJournal, readDeletionJournal, currentJournalEntries } from '../lib/deletion-journal.ts';
import { purgeExpiredGoals, trashGoal } from '../lib/goal-trash.ts';
import { purgeExpiredDocuments, trashDocument } from '../lib/transitions.ts';
import { neonBranches, neonCli } from '../lib/neon-cli.ts';

config({ path: '.env.local', quiet: true });
const [projectId, parentBranchId] = process.argv.slice(2);
const url = process.env.DATABASE_URL;
const token = process.env.BLOB_READ_WRITE_TOKEN;
if (!url || !token || !process.env.VC_FICTIONAL_DB_HOST ||
    new URL(url).hostname !== process.env.VC_FICTIONAL_DB_HOST ||
    !/^square-fire-[a-z0-9]+$/.test(projectId ?? '') || !/^br-[a-z0-9-]+$/.test(parentBranchId ?? '')) {
  throw new Error('A verified fictional branch, private Blob token, project ID, and parent branch ID are required.');
}
const exec = promisify(execFile);
const branches = await neonBranches(projectId);
const parent = branches.find((branch) => branch.id === parentBranchId);
if (!parent || parent.primary || !parent.name.startsWith('vc-fictional-dev-') || parent.init_source !== 'parent-schema') {
  throw new Error('The selected parent is not the isolated schema-only fictional branch.');
}

const runId = randomUUID();
const owner = `fictional-provider-restore-${runId}`;
const namespace = `fictional-${runId.replaceAll('-', '')}`;
process.env.VC_JOURNAL_NAMESPACE = namespace;
const blobPath = `fictional-restore/${runId}.eml`;
const sourceText = `Fictional orientation at 10:00 for ${runId}`;
const branchName = `vc-restore-rehearsal-${runId.slice(0, 8)}`;
const snapshotName = `vc-restore-point-${runId.slice(0, 8)}`;
let branchId: string | undefined;
let snapshotId: string | undefined;
let participantId: string | undefined;
let runError: unknown;
let verified = false;
async function snapshots() {
  const value = JSON.parse(await neonCli(['snapshots', 'list', '--project-id', projectId, '--output', 'json'])) as unknown;
  return (Array.isArray(value) ? value : (value as { snapshots?: unknown[] }).snapshots ?? []) as
    { id: string; name: string }[];
}
try {
  const participant = await db().participant.create({ data: { clerkUserId: owner } });
  participantId = participant.id;
  const goal = await db().goal.create({ data: { participantId, title: `Fictional learning goal ${runId}`, isPriority: true } });
  await put(blobPath, sourceText, { access: 'private', token, addRandomSuffix: false, contentType: 'message/rfc822' });
  const source = await db().sourceDocument.create({ data: { participantId,
    filename: 'fictional-orientation.eml', mimeType: 'message/rfc822', blobPath } });
  const requirement = await db().requirement.create({ data: { participantId,
    sourceDocumentId: source.id, statement: sourceText, status: 'PARTICIPANT_CONFIRMED' } });
  const plan = await db().planVersion.create({ data: { participantId, version: 1, status: 'APPROVED',
    content: { steps: [`Pursue ${goal.title}`, `Review ${sourceText}`] },
    planGoals: { create: { goalId: goal.id } }, planRequirements: { create: { requirementId: requirement.id } } } });
  await setTimeout(1800);
  const restorePoint = new Date().toISOString();
  const expiresAt = new Date(Date.now() + 2 * 3600000).toISOString().replace(/\.\d{3}Z$/, 'Z');
  await neonCli(['snapshots', 'create', '--project-id', projectId, '--branch', parentBranchId,
    '--name', snapshotName, '--timestamp', restorePoint, '--expires-at', expiresAt,
    '--output', 'json'], 45000);
  snapshotId = (await snapshots()).find((item) => item.name === snapshotName)?.id;
  if (!snapshotId || !/^snap-[a-z0-9-]+$/.test(snapshotId)) {
    throw new Error('The short-lived fictional snapshot could not be verified.');
  }
  await setTimeout(1800);
  await trashGoal(owner, goal.id);
  await trashDocument(owner, source.id);
  const expired = new Date(Date.now() - 1000);
  await db().goal.update({ where: { id: goal.id }, data: { purgeAfter: expired } });
  await db().sourceDocument.update({ where: { id: source.id }, data: { purgeAfter: expired } });
  if (await purgeExpiredGoals() < 1 || await purgeExpiredDocuments() < 1) throw new Error('Fictional purge failed.');
  await publishDeletionJournal();
  const current = currentJournalEntries(await readDeletionJournal());
  if (!current.some((entry) => entry.entityId === goal.id && entry.action === 'purged') ||
      !current.some((entry) => entry.entityId === source.id && entry.action === 'purged')) {
    throw new Error('Independent journal omitted a purged fictional record.');
  }
  await neonCli(['api', `/projects/${projectId}/snapshots/${snapshotId}/restore`, '-X', 'POST',
    '-F', `name=${branchName}`, '-F', `target_branch_id=${parentBranchId}`,
    '-F', 'finalize_restore=false'], 45000);
  branchId = (await neonBranches(projectId)).find((item) => item.name === branchName)?.id;
  if (!branchId || !/^br-[a-z0-9-]+$/.test(branchId)) throw new Error('Neon did not return a safe rehearsal branch ID.');
  await neonCli(['api', `/projects/${projectId}/branches/${branchId}`, '-X', 'PATCH',
    '-F', `branch.expires_at=${expiresAt}`], 30000);
  const branch = (await neonBranches(projectId)).find((item) => item.id === branchId);
  if (!branch || branch.name !== branchName || branch.primary || !branch.expires_at) {
    throw new Error('Created branch identity or expiry did not match the rehearsal request.');
  }
  const endpointResult = JSON.parse(await neonCli(['api', `/projects/${projectId}/endpoints`])) as
    { endpoints?: { branch_id: string }[] };
  if (!endpointResult.endpoints?.some((endpoint) => endpoint.branch_id === branchId)) {
    await neonCli(['api', `/projects/${projectId}/endpoints`, '-X', 'POST',
      '-F', `endpoint.branch_id=${branchId}`, '-F', 'endpoint.type=read_write'], 45000);
  }
  const restoredUrl = await neonCli(['connection-string', branchId, '--project-id', projectId, '--pooled']);
  if (!restoredUrl.startsWith('postgresql://')) throw new Error('Neon did not return a restored branch connection.');
  if (new URL(restoredUrl).hostname === new URL(url).hostname) throw new Error('Rehearsal target equals the parent host.');
  const restored = new PrismaClient({ adapter: new PrismaNeon({ connectionString: restoredUrl }) });
  try {
    const beforeGoal = await restored.goal.findUnique({ where: { id: goal.id } });
    const beforeSource = await restored.sourceDocument.findUnique({ where: { id: source.id } });
    const beforePlan = await restored.planVersion.findUnique({ where: { id: plan.id } });
    if (beforeGoal?.state !== 'ACTIVE' || !beforeGoal.title || beforeSource?.state !== 'ACTIVE' ||
        !beforeSource.filename || beforePlan?.status !== 'APPROVED') {
      throw new Error('Point-in-time branch did not contain the pre-deletion fictional state.');
    }
    const replay = await exec(process.execPath, ['scripts/Replay-Deletion-Journal.ts'], { timeout: 120000, env: {
      ...process.env, DATABASE_URL: restoredUrl, VC_RESTORE_TARGET_HOST: new URL(restoredUrl).hostname,
      VC_RESTORE_OFFLINE: 'true', VC_JOURNAL_NAMESPACE: namespace,
      VC_RESTORE_PROJECT_ID: projectId, VC_RESTORE_BRANCH_ID: branchId,
    } });
    if (!replay.stdout.includes('PASS: replayed independent journal')) throw new Error('Offline replay did not finish.');
    const [afterGoal, afterSource, afterRequirement, afterPlan] = await Promise.all([
      restored.goal.findUnique({ where: { id: goal.id } }),
      restored.sourceDocument.findUnique({ where: { id: source.id } }),
      restored.requirement.findUnique({ where: { id: requirement.id } }),
      restored.planVersion.findUnique({ where: { id: plan.id } }),
    ]);
    const checks = {
      goalPurged: afterGoal?.state === 'PURGED' && !afterGoal.title,
      sourcePurged: afterSource?.state === 'PURGED' && !afterSource.filename && !afterSource.blobPath,
      requirementRedacted: !afterRequirement?.statement,
      planNeedsReview: afterPlan?.status === 'NEEDS_REVIEW',
      goalAbsentFromPlan: !JSON.stringify(afterPlan?.content).includes(goal.title!),
      sourceAbsentFromPlan: !JSON.stringify(afterPlan?.content).includes(sourceText),
    };
    if (Object.values(checks).some((passed) => !passed)) {
      throw new Error(`Replayed provider restore did not satisfy every redaction check: ${JSON.stringify(checks)}`);
    }
    const blob = await get(blobPath, { access: 'private', token });
    if (blob) throw new Error('Deleted fictional Blob remained readable after replay.');
    verified = true;
  } finally { await restored.$disconnect(); }
} catch (error) {
  runError = error;
} finally {
  const cleanupErrors: Error[] = [];
  let createdBranch = branchId;
  try {
    const matches = (await neonBranches(projectId)).filter((item) => item.name === branchName);
    if (matches.length > 1 || matches.some((item) => item.primary || item.id === parentBranchId)) {
      throw new Error('Unexpected rehearsal branch identity; manual review is required.');
    }
    createdBranch = matches[0]?.id ?? branchId;
    if (createdBranch) {
      await neonCli(['branches', 'delete', createdBranch, '--project-id', projectId], 45000);
      if ((await neonBranches(projectId)).some((item) => item.id === createdBranch)) {
        throw new Error('Temporary branch still exists after deletion.');
      }
    }
  } catch (error) { cleanupErrors.push(new Error(`Temporary branch cleanup failed: ${String(error)}`)); }
  try {
    const matches = (await snapshots()).filter((item) => item.name === snapshotName);
    if (matches.length > 1) throw new Error('Multiple matching snapshots need manual review.');
    const createdSnapshot = matches[0]?.id ?? snapshotId;
    if (createdSnapshot) {
      await neonCli(['snapshots', 'delete', createdSnapshot, '--project-id', projectId], 45000);
      if ((await snapshots()).some((item) => item.id === createdSnapshot)) {
        throw new Error('Temporary snapshot still exists after deletion.');
      }
    }
  } catch (error) { cleanupErrors.push(new Error(`Temporary snapshot cleanup failed: ${String(error)}`)); }
  if (participantId) {
    try {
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
      if (await db().participant.count({ where: { id: participantId } })) {
        throw new Error('Fictional participant still exists.');
      }
    } catch (error) { cleanupErrors.push(new Error(`Fictional database cleanup failed: ${String(error)}`)); }
  }
  try {
    const journal = await list({ prefix: `vc-deletion-journal/${namespace}/`, token, limit: 1000 });
    if (journal.hasMore) throw new Error('Journal cleanup needs pagination; stop for review.');
    if (journal.blobs.length) await del(journal.blobs.map((blob) => blob.pathname), { token });
    await del(blobPath, { token });
    const remaining = await list({ prefix: `vc-deletion-journal/${namespace}/`, token, limit: 1000 });
    const fixture = await list({ prefix: `fictional-restore/${runId}`, token, limit: 1000 });
    if (remaining.blobs.length || fixture.blobs.some((blob) => blob.pathname === blobPath)) {
      throw new Error('Private rehearsal files still appear after deletion.');
    }
  } catch (error) { cleanupErrors.push(new Error(`Private file cleanup failed: ${String(error)}`)); }
  if (cleanupErrors.length) throw new AggregateError(
    runError ? [runError, ...cleanupErrors] : cleanupErrors,
    'Rehearsal cleanup failed; inspect and resolve every leftover resource.',
  );
}
if (runError) throw runError;
if (!verified) throw new Error('Rehearsal ended without verifying the restored records.');
console.log('PASS: actual Neon snapshot restored fictional goal, source, and plan; offline journal replay purged them again and private Blob stayed absent.');
console.log('PASS: temporary snapshot, branch, fictional database rows, and isolated private files were removed and verified.');
