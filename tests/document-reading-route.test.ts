import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { routeDocumentReading, type ReviewedExample } from '../lib/document-reading-route.ts';

const previous = process.env.VC_DOCUMENT_REVIEW_MODE;
before(() => { process.env.VC_DOCUMENT_REVIEW_MODE = 'fictional'; });
after(() => { if (previous === undefined) delete process.env.VC_DOCUMENT_REVIEW_MODE; else process.env.VC_DOCUMENT_REVIEW_MODE = previous; });

const examples: ReviewedExample[] = [{
  id: 'fictional-check-in-v1', kind: 'email',
  requiredPhrases: ['Fictional check-in notice', 'Report to Sample Community Center'],
}];

test('clear familiar fictional reading follows participant review', () => {
  assert.deepEqual(routeDocumentReading('email', 'Fictional check-in notice\nReport to Sample Community Center on Friday.', false, examples),
    { status: 'FAMILIAR_CLEAR', reason: null, referenceId: 'fictional-check-in-v1' });
});

test('unfamiliar, unclear, and ambiguously matched readings need human review', () => {
  assert.equal(routeDocumentReading('email', 'A different fictional notice with enough words.', false, examples).status, 'HUMAN_REVIEW_PENDING');
  assert.equal(routeDocumentReading('email', 'Fictional check-in notice. Report to Sample Community Center on [unclear day].', false, examples).status, 'HUMAN_REVIEW_PENDING');
  assert.equal(routeDocumentReading('email', 'Fictional check-in notice. Report to Sample Community Center on Friday.', true, examples).status, 'HUMAN_REVIEW_PENDING');
  assert.equal(routeDocumentReading('email', 'Fictional check-in notice. Report to Sample Community Center on Friday.', false, [...examples, { ...examples[0], id: 'fictional-second' }]).status, 'HUMAN_REVIEW_PENDING');
  assert.equal(routeDocumentReading('pdf', 'Fictional check-in notice. Report to Sample Community Center on Friday.', false, examples).status, 'HUMAN_REVIEW_PENDING');
});

test('no example is automatically trusted and disabled mode preserves the existing fictional demo', () => {
  assert.equal(routeDocumentReading('email', 'Fictional check-in notice. Report to Sample Community Center.', false).status, 'HUMAN_REVIEW_PENDING');
  process.env.VC_DOCUMENT_REVIEW_MODE = 'off';
  assert.equal(routeDocumentReading('email', 'Any fictional notice with enough words.', false, examples).status, 'LEGACY');
  process.env.VC_DOCUMENT_REVIEW_MODE = 'fictional';
});
