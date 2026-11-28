import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { readDocumentText } from '../lib/document-text.ts';
import { sourcePassageStatus } from '../lib/source-passage-guard.ts';

test('unclear PTK rehearsal notice blocks both unclear and readable excerpts from confirmation', async () => {
  const raw = await readFile('fixtures/Day4_Unclear_Program_Notice.eml');
  const reading = await readDocumentText('email', raw);
  assert.equal(reading.needsClarification, true);
  assert.match(reading.text, /\[day illegible\]/);
  assert.equal(sourcePassageStatus(reading.text, 'Please attend [number illegible] sessions by December [day illegible], 2026.', reading.needsClarification), 'NEEDS_CLARIFICATION');
  assert.equal(sourcePassageStatus(reading.text, 'Program: Community Skills Sessions', reading.needsClarification), 'NEEDS_CLARIFICATION');
});

test('clear PTK rehearsal notice still permits participant review of its exact passage', async () => {
  const raw = await readFile('fixtures/Day4_Clear_Program_Notice.eml');
  const reading = await readDocumentText('email', raw);
  assert.equal(reading.needsClarification, false);
  assert.equal(sourcePassageStatus(reading.text, 'You are required to attend the Job Readiness orientation on December 4, 2026, at 10:00 a.m. at the Sample Community Learning Center, Room 2.', reading.needsClarification), 'AWAITING_PARTICIPANT_REVIEW');
});
