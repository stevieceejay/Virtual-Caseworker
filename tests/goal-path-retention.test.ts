import assert from 'node:assert/strict';
import { test } from 'node:test';
import { auditRestoredDeletion } from '../lib/restore-audit.ts';

const id = '00000000-0000-4000-8000-000000000001';
const participantId = '00000000-0000-4000-8000-000000000002';

test('restore audit rejects path answers left on a purged fictional goal', () => {
  const expected = { kind: 'goal' as const, id, participantId, state: 'PURGED' as const, purgeAfter: null };
  assert.match(auditRestoredDeletion(expected, { kind: 'goal', id, participantId, state: 'PURGED', title: null,
    pathType: 'education', pathAnswerCount: 1, linkedTextCount: 0, approvedPlanCount: 0 })[0], /content/);
  assert.deepEqual(auditRestoredDeletion(expected, { kind: 'goal', id, participantId, state: 'PURGED', title: null,
    pathType: null, pathAnswerCount: 0, linkedTextCount: 0, approvedPlanCount: 0 }), []);
});
