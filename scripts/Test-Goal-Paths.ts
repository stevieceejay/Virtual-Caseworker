import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { config } from 'dotenv';

config({ path: '.env.local', quiet: true });
const expected = 'ep-small-waterfall-bfwdylmo';
if (!process.env.DATABASE_URL || !process.env.DIRECT_URL ||
    !new URL(process.env.DATABASE_URL).hostname.startsWith(`${expected}-pooler.`) ||
    !new URL(process.env.DIRECT_URL).hostname.startsWith(`${expected}.`)) {
  throw new Error('Goal-path check refuses to write outside the isolated fictional-data branch.');
}

const { db } = await import('../lib/db.ts');
const { saveGoal, stateFor } = await import('../lib/journey.ts');
const { saveGoalPath } = await import('../lib/goal-path.ts');
const owner = `fictional-goal-path-${randomUUID()}`;
const stranger = `fictional-stranger-${randomUUID()}`;
let failure: unknown;
try {
  const goal = await saveGoal(owner, 'Earn a fictional diploma');
  await saveGoalPath(owner, goal.id, { action: 'choose', path: 'education' });
  await saveGoalPath(owner, goal.id, { action: 'answer', key: 'past', text: 'Some fictional high school classes' });
  const saved = (await stateFor(owner)).goals.find((item) => item.id === goal.id);
  assert.equal(saved?.pathType, 'education');
  assert.deepEqual(saved?.pathAnswers, { past: 'Some fictional high school classes' });
  await assert.rejects(() => saveGoalPath(stranger, goal.id, { action: 'answer', key: 'past', text: 'Wrong owner' }), /Active goal not found/);
  await assert.rejects(() => saveGoalPath(owner, goal.id, { action: 'answer', key: 'history', text: 'Wrong path question' }), /Choose a question in this path/);
  await assert.rejects(() => saveGoalPath(owner, goal.id, { action: 'answer', key: 'past', text: 'x'.repeat(501) }), /500 characters/);
  await assert.rejects(() => saveGoalPath(owner, goal.id, { action: 'choose', path: 'work' }), /saved answers/);
  await saveGoalPath(owner, goal.id, { action: 'answer', key: 'past', text: '' });
  assert.deepEqual((await stateFor(owner)).goals.find((item) => item.id === goal.id)?.pathAnswers, { past: '' });
  console.log('PASS: fictional goal-path save, reload, correction, ownership, invalid question, length, and path-change guard.');
} catch (error) { failure = error; }
try {
  const participant = await db().participant.findUnique({ where: { clerkUserId: owner } });
  if (participant) {
    await db().goal.deleteMany({ where: { participantId: participant.id } });
    await db().participant.delete({ where: { id: participant.id } });
  }
  if (await db().participant.findUnique({ where: { clerkUserId: owner } })) throw new Error('Fictional goal-path fixture remained after cleanup.');
} catch (cleanupError) { failure = failure ? new AggregateError([failure, cleanupError], 'Test and cleanup failed') : cleanupError; }
if (failure) throw failure;
