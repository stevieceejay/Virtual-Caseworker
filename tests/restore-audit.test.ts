import assert from 'node:assert/strict';
import { test } from 'node:test';
import { auditRestoredDeletion, validateDeletionManifest } from '../lib/restore-audit.ts';

const id = '11111111-1111-4111-8111-111111111111';
const participantId = '22222222-2222-4222-8222-222222222222';

test('restore audit rejects missing, malformed, and duplicate deletion records', () => {
  assert.throws(() => validateDeletionManifest({}), /required/);
  assert.throws(() => validateDeletionManifest({ deletions: [{ kind: 'goal', id, participantId, state: 'TRASH', purgeAfter: null }] }), /Invalid/);
  const record = { kind: 'goal', id, participantId, state: 'PURGED', purgeAfter: null };
  assert.throws(() => validateDeletionManifest({ deletions: [record, record] }), /Duplicate/);
});

test('restore audit blocks a purged goal resurrected with its wording and approved plan', () => {
  const [expected] = validateDeletionManifest({ deletions: [{ kind: 'goal', id, participantId, state: 'PURGED', purgeAfter: null }] });
  const problems = auditRestoredDeletion(expected, { kind: 'goal', id, participantId, state: 'ACTIVE',
    title: 'Fictional learning goal', linkedTextCount: 1, approvedPlanCount: 1 });
  assert.equal(problems.length, 3);
  assert.deepEqual(auditRestoredDeletion(expected, { kind: 'goal', id, participantId, state: 'PURGED',
    title: null, linkedTextCount: 0, approvedPlanCount: 0 }), []);
});

test('restore audit blocks an altered Trash deadline', () => {
  const purgeAfter = '2026-12-21T00:00:00.000Z';
  const [expected] = validateDeletionManifest({ deletions: [{ kind: 'source', id, participantId, state: 'TRASH', purgeAfter }] });
  assert.match(auditRestoredDeletion(expected, { kind: 'source', id, participantId, state: 'TRASH',
    purgeAfter: new Date('2027-01-01'), linkedTextCount: 0, approvedPlanCount: 0 })[0], /deadline/);
});
