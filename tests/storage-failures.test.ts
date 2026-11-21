import assert from 'node:assert/strict';
import { test } from 'node:test';
import { errorDetails } from '../lib/error.ts';
import { stateFor } from '../lib/journey.ts';
import { auditOrphanDocuments } from '../lib/orphan-audit.ts';
import { saveBlobAndRecord } from '../lib/storage.ts';

test('uncertain Blob upload result tries cleanup and never creates a document record', async () => {
  const failure = new Error('fictional Blob outage');
  const calls: string[] = [];
  await assert.rejects(
    saveBlobAndRecord({
      upload: async () => { calls.push('upload'); throw failure; },
      createRecord: async () => { calls.push('record'); return { id: 'should-not-exist' }; },
      removeUpload: async () => { calls.push('cleanup'); },
    }),
    (error: unknown) => error === failure,
  );
  assert.deepEqual(calls, ['upload', 'cleanup']);
});

test('Neon record failure removes the uploaded file and retains the original error', async () => {
  const failure = new Error('fictional Neon write outage');
  const calls: string[] = [];
  await assert.rejects(
    saveBlobAndRecord({
      upload: async () => { calls.push('upload'); },
      createRecord: async () => { calls.push('record'); throw failure; },
      removeUpload: async () => { calls.push('cleanup'); },
    }),
    (error: unknown) => error === failure,
  );
  assert.deepEqual(calls, ['upload', 'record', 'cleanup']);
});

test('failed cleanup retains both failures for follow-up', async () => {
  const writeFailure = new Error('fictional Neon write outage');
  const cleanupFailure = new Error('fictional Blob cleanup outage');
  await assert.rejects(
    saveBlobAndRecord({
      upload: async () => {},
      createRecord: async () => { throw writeFailure; },
      removeUpload: async () => { throw cleanupFailure; },
      cleanupRetryDelayMs: 0,
    }),
    (error: unknown) => error instanceof AggregateError &&
      error.errors[0] === writeFailure && error.errors[1] === cleanupFailure,
  );
});

test('transient cleanup failure retries before reporting the original Neon error', async () => {
  const writeFailure = new Error('fictional Neon write outage');
  let cleanupAttempts = 0;
  await assert.rejects(
    saveBlobAndRecord({
      upload: async () => {},
      createRecord: async () => { throw writeFailure; },
      removeUpload: async () => {
        cleanupAttempts += 1;
        if (cleanupAttempts === 1) throw new Error('temporary cleanup failure');
      },
      cleanupRetryDelayMs: 0,
    }),
    (error: unknown) => error === writeFailure,
  );
  assert.equal(cleanupAttempts, 2);
});

test('Neon retrieval failure stays a read failure and does not invent a plan', async () => {
  const failure = new Error('fictional Neon read outage with internal details');
  await assert.rejects(
    stateFor('fictional-participant', async () => { throw failure; }),
    (error: unknown) => error === failure,
  );
  assert.deepEqual(errorDetails(failure, 'Saved records could not be loaded. Please try again.'), {
    status: 500,
    message: 'Saved records could not be loaded. Please try again.',
  });
});

test('orphan audit skips recent, malformed, and referenced files across pages', async () => {
  const owner = '11111111-1111-4111-8111-111111111111';
  const oldOrphan = `${owner}/22222222-2222-4222-8222-222222222222.eml`;
  const referenced = `${owner}/33333333-3333-4333-8333-333333333333.eml`;
  const recent = `${owner}/44444444-4444-4444-8444-444444444444.eml`;
  const now = new Date('2026-11-20T12:00:00Z');
  const calls: string[] = [];
  const result = await auditOrphanDocuments({
    listPage: async (cursor) => {
      calls.push(cursor || 'first');
      if (!cursor) return {
        blobs: [
          { pathname: oldOrphan, uploadedAt: '2026-11-18T12:00:00Z' },
          { pathname: referenced, uploadedAt: '2026-11-18T12:00:00Z' },
          { pathname: recent, uploadedAt: '2026-11-20T11:00:00Z' },
        ],
        cursor: 'second', hasMore: true,
      };
      return { blobs: [{ pathname: 'other-app/file.eml', uploadedAt: '2026-11-18T12:00:00Z' }], hasMore: false };
    },
    referencedPaths: async (paths) => {
      assert.deepEqual(paths, [oldOrphan, referenced]);
      return new Set([referenced]);
    },
    now,
    minimumAgeMs: 24 * 60 * 60 * 1000,
  });
  assert.deepEqual(result, { scanned: 4, eligible: 2, candidates: [oldOrphan] });
  assert.deepEqual(calls, ['first', 'second']);
});

test('orphan audit fails closed when Neon cannot check references', async () => {
  const oldPath = '11111111-1111-4111-8111-111111111111/22222222-2222-4222-8222-222222222222.eml';
  await assert.rejects(auditOrphanDocuments({
    listPage: async () => ({ blobs: [{ pathname: oldPath, uploadedAt: '2026-11-18T12:00:00Z' }], hasMore: false }),
    referencedPaths: async () => { throw new Error('fictional Neon read outage'); },
    now: new Date('2026-11-20T12:00:00Z'),
    minimumAgeMs: 24 * 60 * 60 * 1000,
  }), /fictional Neon read outage/);
});
