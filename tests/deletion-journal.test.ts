import assert from 'node:assert/strict';
import { test } from 'node:test';
import { currentJournalEntries, syncDeletionAfterSave, type JournalEntry } from '../lib/deletion-journal.ts';
import { replayDeletions } from '../lib/deletion-replay.ts';

const base: JournalEntry = {
  eventId: '11111111-1111-4111-8111-111111111111',
  participantId: '22222222-2222-4222-8222-222222222222',
  kind: 'goal', entityId: '33333333-3333-4333-8333-333333333333',
  action: 'trashed', occurredAt: '2026-11-21T10:00:00.000Z',
  expiresAt: '2027-03-21T10:00:00.000Z', purgeAfter: '2026-12-21T10:00:00.000Z',
};

test('journal chooses the latest action for each deleted item', () => {
  const purged: JournalEntry = { ...base, eventId: '44444444-4444-4444-8444-444444444444',
    action: 'purged', occurredAt: '2026-12-21T10:00:01.000Z', purgeAfter: null };
  assert.deepEqual(currentJournalEntries([purged, base]), [purged]);
});

test('journal fails closed on invalid data or ambiguous ordering', () => {
  assert.throws(() => currentJournalEntries([{ ...base, entityId: 'bad-id' }]), /invalid/);
  assert.throws(() => currentJournalEntries([base, { ...base, action: 'restored', purgeAfter: null }]), /ambiguous/);
});

test('replay refuses an empty independent journal before database access', async () => {
  await assert.rejects(replayDeletions([]), /Empty independent journal/);
});

test('journal sync remains off until explicitly enabled', async () => {
  const old = process.env.VC_JOURNAL_ENABLED;
  delete process.env.VC_JOURNAL_ENABLED;
  try { await assert.doesNotReject(syncDeletionAfterSave()); }
  finally {
    if (old === undefined) delete process.env.VC_JOURNAL_ENABLED;
    else process.env.VC_JOURNAL_ENABLED = old;
  }
});
