import assert from 'node:assert/strict';
import test from 'node:test';
import { parsePlanAnswers, planPrompt } from '../lib/plan-ai.ts';

const answer = { action: 'Call the fictional barber school', progress: 'Get application details', date: '', strength: '', support: '', barrier: '', response: '' };

test('planning request requires a participant step and limits every field', () => {
  assert.equal(parsePlanAnswers(answer).action, answer.action);
  assert.throws(() => parsePlanAnswers({ ...answer, action: '' }), /Enter one step/);
  assert.throws(() => parsePlanAnswers({ ...answer, barrier: 'x'.repeat(61) }), /shorten/);
  assert.throws(() => parsePlanAnswers({ ...answer, progress: 7 }), /shorten/);
  assert.throws(() => parsePlanAnswers({ ...answer, date: 'tomorrow' }), /valid personal target/);
});

test('planning prompt labels the input as participant notes', () => {
  const prompt = planPrompt(answer);
  assert.match(prompt, /not verified facts or formal requirements/);
  assert.match(prompt, /Call the fictional barber school/);
  assert.match(prompt, /Do not add facts/);
});
