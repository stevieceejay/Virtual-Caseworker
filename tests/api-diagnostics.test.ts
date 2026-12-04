import assert from 'node:assert/strict';
import { test } from 'node:test';
import { safeErrorDiagnostic, safeFailureRecord } from '../lib/error.ts';

test('server diagnostic keeps only a reference, route, stage, type, and allowlisted code', () => {
  const secret = 'fictional://secret-and-document-text';
  const error = Object.assign(new Error(secret), { code: 'P1001', cause: new Error(secret) });
  const record = safeFailureRecord(error, 'fictional-reference', { route: '/api/documents', stage: 'document_save' });
  assert.deepEqual(record, { reference: 'fictional-reference', route: '/api/documents',
    stage: 'document_save', type: 'Error', code: 'P1001' });
  assert.equal(JSON.stringify(record).includes(secret), false);
});

test('unexpected codes and custom error names cannot enter diagnostics', () => {
  const error = Object.assign(new Error('sensitive content'), { code: 'secret-value' });
  error.name = 'sensitive content';
  assert.deepEqual(safeErrorDiagnostic(error), { type: 'Error', code: null });
});
