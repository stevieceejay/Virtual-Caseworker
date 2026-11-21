import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JourneyError } from '../lib/error.ts';
import { requireSameOrigin } from '../lib/origin.ts';

test('write origin is limited to the app host', () => {
  const request = (origin?: string) => new Request('http://localhost:3000/api/goals', {
    headers: origin === undefined ? {} : { origin },
  });
  assert.doesNotThrow(() => requireSameOrigin(request()));
  assert.doesNotThrow(() => requireSameOrigin(request('http://localhost:3000')));
  assert.throws(() => requireSameOrigin(request('https://unrelated.example')), (error: unknown) =>
    error instanceof JourneyError && error.status === 403);
  assert.throws(() => requireSameOrigin(request('not a valid origin')), (error: unknown) =>
    error instanceof JourneyError && error.status === 403);
});
