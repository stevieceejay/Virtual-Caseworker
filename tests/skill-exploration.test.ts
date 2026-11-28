import assert from 'node:assert/strict';
import test from 'node:test';
import { findSkills } from '../data/skills.ts';
import { explorationPrompt, parseExplorationInput } from '../lib/skill-exploration.ts';

test('skill browsing filters categories and lets an unknown interest remain searchable', () => {
  assert.ok(findSkills('', 'Career Skills').every((idea) => idea.category === 'Career Skills'));
  assert.deepEqual(findSkills('email', 'All').map((idea) => idea.id), ['email-basics', 'online-forms', 'online-privacy']);
  assert.deepEqual(findSkills('barbering', 'All'), []);
});

test('exploration input accepts a chosen skill and bounded question', () => {
  assert.deepEqual(parseExplorationInput({ skill: ' Barbering ', question: ' How can I explore it? ' }), { skill: 'Barbering', question: 'How can I explore it?' });
  for (const input of [null, {}, { skill: '', question: 'Hello' }, { skill: 'Writing', question: '' }, { skill: 'a'.repeat(101), question: 'Hello' }, { skill: 'Writing', question: 'a'.repeat(401) }]) {
    assert.throws(() => parseExplorationInput(input));
  }
});

test('AI prompt identifies participant content as question and rules out mastery claims', () => {
  const prompt = explorationPrompt({ skill: 'Writing', question: 'Where do I start?' });
  assert.match(prompt, /Selected skill: "Writing"/);
  assert.match(prompt, /Participant question: "Where do I start\?"/);
  assert.match(prompt, /Do not claim the participant has mastered/);
});
