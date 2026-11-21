import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JourneyError } from '../lib/error.ts';
import { createOrReplay, requireRequestId } from '../lib/request-id.ts';

const requestId = '11111111-1111-4111-8111-111111111111';

test('request IDs must be UUIDs and are normalized', () => {
  assert.equal(requireRequestId(requestId.toUpperCase()), requestId);
  assert.throws(() => requireRequestId(undefined), (error: unknown) => error instanceof JourneyError && error.status === 400);
  assert.throws(() => requireRequestId('not-a-uuid'), (error: unknown) => error instanceof JourneyError && error.status === 400);
});

test('matching retry returns the existing record without another write', async () => {
  const original = { id: 'saved-once', title: 'Fictional goal' };
  let writes = 0;
  const result = await createOrReplay({
    findExisting: async () => original,
    matches: (saved) => saved.title === 'Fictional goal',
    create: async () => { writes += 1; return { id: 'duplicate', title: 'Fictional goal' }; },
  });
  assert.equal(result.id, original.id);
  assert.equal(writes, 0);
});

test('same request ID with different content is rejected', async () => {
  await assert.rejects(createOrReplay({
    findExisting: async () => ({ id: 'saved-once', title: 'Original fictional goal' }),
    matches: (saved) => saved.title === 'Changed fictional goal',
    create: async () => ({ id: 'duplicate', title: 'Changed fictional goal' }),
  }), (error: unknown) => error instanceof JourneyError && error.status === 409);
});

test('unique race rechecks the saved record before returning', async () => {
  const saved = { id: 'saved-by-first-request', title: 'Fictional goal' };
  let checks = 0;
  const result = await createOrReplay({
    findExisting: async () => { checks += 1; return checks === 1 ? null : saved; },
    matches: (record) => record.title === saved.title,
    create: async () => { throw Object.assign(new Error('unique constraint'), { code: 'P2002' }); },
  });
  assert.equal(result.id, saved.id);
  assert.equal(checks, 2);
});

test('an unrelated database failure is never reported as a retry success', async () => {
  const failure = new Error('fictional Neon outage');
  await assert.rejects(createOrReplay({
    findExisting: async () => null,
    matches: () => true,
    create: async () => { throw failure; },
  }), (error: unknown) => error === failure);
});
