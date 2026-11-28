import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sourceClaimSuggestions } from '../lib/source-claim-suggestions.ts';

test('fictional labeled source details retain exact passages and do not infer conditions', () => {
  const text = 'FICTIONAL TRAINING NOTICE\nIssuing agency: Sample County Office\nJudge: Example Person\nIssue date: 2026-11-23\nCondition: Attend a sample orientation.';
  assert.deepEqual(sourceClaimSuggestions(text), [
    { field: 'claimedIssuer', value: 'Sample County Office', passage: 'Issuing agency: Sample County Office' },
    { field: 'claimedOfficial', value: 'Example Person', passage: 'Judge: Example Person' },
    { field: 'documentDate', value: '2026-11-23', passage: 'Issue date: 2026-11-23' },
  ]);
});

test('unlabeled, unclear, invalid, and conflicting lines do not become one invented fact', () => {
  const text = 'Sample County Office\nCourt: [unclear]\nJudge: [illegible]\nDocument date: 2026-02-30\n' +
    'Probation office: Sample Office A\nProbation office: Sample Office B\nDate: 2026-11-23';
  assert.deepEqual(sourceClaimSuggestions(text), [
    { field: 'claimedIssuer', value: 'Sample Office A', passage: 'Probation office: Sample Office A' },
    { field: 'claimedIssuer', value: 'Sample Office B', passage: 'Probation office: Sample Office B' },
  ]);
});

test('a clear document with no labeled source gives no suggestion', () => {
  assert.deepEqual(sourceClaimSuggestions('Attend the fictional orientation on Friday.'), []);
});
