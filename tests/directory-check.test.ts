import assert from 'node:assert/strict';
import { test } from 'node:test';
import { officialDirectories } from '../data/official-directories.ts';
import { validateDirectoryCheck } from '../lib/directory-check.ts';

const valid = { directoryId: 'la-probation', claimedIssuer: 'Fictional Los Angeles probation office',
  claimedOfficial: '', documentDate: '2026-11-23', result: 'MATCH',
  note: 'The office name appears on the live public directory; the condition was not checked.' };

test('directory match never creates an issuer or condition verification result', () => {
  const checked = validateDirectoryCheck(valid);
  assert.equal(checked.result, 'MATCH');
  assert.equal(checked.parsedDocumentDate?.toISOString().slice(0, 10), '2026-11-23');
  assert.equal('issuerConfirmed' in checked, false);
  assert.equal('conditionConfirmed' in checked, false);
  assert.equal(officialDirectories.find((item) => item.id === checked.directoryId)?.url, 'https://probation.lacounty.gov/');
});

test('historical mismatch and confidential juvenile record can stay unresolved', () => {
  assert.equal(validateDirectoryCheck({ ...valid, directoryId: 'la-court-officers', result: 'MISMATCH',
    note: 'Current permanent assignment differs; historical or temporary assignment remains unknown.' }).result, 'MISMATCH');
  assert.equal(validateDirectoryCheck({ ...valid, result: 'NOT_PUBLICLY_CHECKABLE',
    note: 'Juvenile case details are not available in the public office directory.' }).result, 'NOT_PUBLICLY_CHECKABLE');
});

test('unapproved links, invalid dates, and empty reasoning are rejected', () => {
  for (const input of [
    { ...valid, directoryId: 'https://example.invalid/fake' },
    { ...valid, documentDate: '2026-02-30' },
    { ...valid, result: 'ISSUER_CONFIRMED' },
    { ...valid, note: 'match' },
    { ...valid, claimedIssuer: '' },
  ]) assert.throws(() => validateDirectoryCheck(input), { status: 400 });
});
