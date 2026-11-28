import { readFile } from 'node:fs/promises';
import { config } from 'dotenv';
import { db } from '../lib/db.ts';
import { auditRestoredDeletion, validateDeletionManifest, type DeletionRecord, type RestoredRecord } from '../lib/restore-audit.ts';

config({ path: '.env.local', quiet: true });
const databaseUrl = process.env.DATABASE_URL;
const expectedHost = process.env.VC_FICTIONAL_DB_HOST;
if (!databaseUrl || !expectedHost || new URL(databaseUrl).hostname !== expectedHost) {
  throw new Error('This rehearsal only runs on the isolated fictional database branch.');
}

const [mode, manifestPath] = process.argv.slice(2);
if (mode === 'export') {
  const now = new Date();
  const [goals, sources] = await Promise.all([
    db().goal.findMany({ where: { state: { in: ['TRASH', 'PURGED'] } }, select: {
      id: true, participantId: true, state: true, purgeAfter: true,
    } }),
    db().sourceDocument.findMany({ where: { state: { in: ['TRASH', 'PURGED'] } }, select: {
      id: true, participantId: true, state: true, purgeAfter: true,
    } }),
  ]);
  const purgedEvents = await db().changeEvent.findMany({ where: {
    action: 'purged', expiresAt: { gt: now }, entityKind: { in: ['goal', 'source'] },
  }, select: { entityKind: true, entityId: true } });
  const recent = new Set(purgedEvents.map((event) => `${event.entityKind}:${event.entityId}`));
  const deletions: DeletionRecord[] = [
    ...goals.map((goal) => ({ kind: 'goal' as const, ...goal })),
    ...sources.map((source) => ({ kind: 'source' as const, ...source })),
  ].filter((row) => row.state === 'TRASH' || recent.has(`${row.kind}:${row.id}`)).map((row) => ({
    kind: row.kind, id: row.id, participantId: row.participantId,
    state: row.state as 'TRASH' | 'PURGED', purgeAfter: row.state === 'TRASH' ? row.purgeAfter?.toISOString() ?? null : null,
  }));
  process.stdout.write(`${JSON.stringify({ capturedAt: now.toISOString(), deletions }, null, 2)}\n`);
} else if (mode === 'audit' && manifestPath) {
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8')) as unknown;
  const deletions = validateDeletionManifest(manifest);
  if (!deletions.length) throw new Error('Empty manifest cannot prove restore safety.');
  const problems: string[] = [];
  for (const expected of deletions) {
    let actual: RestoredRecord | null = null;
    if (expected.kind === 'goal') {
      const goal = await db().goal.findUnique({ where: { id: expected.id }, include: {
        planGoals: { include: { planVersion: true } },
        activityLinks: true, requirementLinks: true,
      } });
      if (goal) actual = { kind: 'goal', id: goal.id, participantId: goal.participantId,
        state: goal.state, title: goal.title, pathType: goal.pathType,
        pathAnswerCount: goal.pathAnswers && typeof goal.pathAnswers === 'object' ? Object.keys(goal.pathAnswers).length : 0,
        isPriority: goal.isPriority, purgeAfter: goal.purgeAfter,
        linkedTextCount: goal.state === 'PURGED' ? goal.activityLinks.length + goal.requirementLinks.length : 0,
        approvedPlanCount: goal.planGoals.filter((link) => link.planVersion.status === 'APPROVED').length };
    } else {
      const source = await db().sourceDocument.findUnique({ where: { id: expected.id }, include: {
        requirements: { include: { planRequirements: { include: { planVersion: true } } } },
      } });
      if (source) actual = { kind: 'source', id: source.id, participantId: source.participantId,
        state: source.state, filename: source.filename, blobPath: source.blobPath, purgeAfter: source.purgeAfter,
        linkedTextCount: source.requirements.filter((item) => item.statement).length,
        approvedPlanCount: source.requirements.flatMap((item) => item.planRequirements)
          .filter((link) => link.planVersion.status === 'APPROVED').length };
    }
    problems.push(...auditRestoredDeletion(expected, actual));
  }
  if (problems.length) throw new Error(`Restore audit failed:\n${problems.join('\n')}`);
  console.log(`PASS: ${deletions.length} deletion records still enforced in fictional restored data.`);
} else {
  throw new Error('Use export or audit <manifest.json>. Keep the manifest outside the restored database.');
}
