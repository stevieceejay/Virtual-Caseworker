import assert from 'node:assert/strict';
import { test } from 'node:test';
import { currentJournalEntries, type JournalEntry } from '../lib/deletion-journal.ts';

const pending: JournalEntry = {
  eventId: '11111111-1111-4111-8111-111111111111',
  participantId: '22222222-2222-4222-8222-222222222222',
  kind: 'source', entityId: '33333333-3333-4333-8333-333333333333',
  action: 'pending', intendedAction: 'trashed',
  occurredAt: '2026-11-21T10:00:00.000Z',
  expiresAt: '2027-03-21T10:00:00.000Z', purgeAfter: null,
};

test('an interrupted save cannot authorize restore replay', () => {
  assert.throws(() => currentJournalEntries([pending]), /unresolved write-ahead marker/);
});

test('a later event does not mask an unresolved marker for another operation', () => {
  const committed: JournalEntry = { ...pending,
    eventId: '44444444-4444-4444-8444-444444444444',
    action: 'purged', intendedAction: undefined,
    occurredAt: '2026-12-21T10:00:00.000Z' };
  assert.throws(() => currentJournalEntries([committed, pending]), /unresolved write-ahead marker/);
});
