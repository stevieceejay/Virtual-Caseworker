import { describe, it } from 'vitest';

// Week 10 floor names. These are Vitest translation tasks, not passing checks.
// Existing Node, Playwright, and fictional service tests are recorded separately.
describe('M1 — goal and intake', () => {
  it.todo('a saved goal is still there after return');
  it.todo('intake resumes at the next unanswered question');
  it.todo('saved message follows a successful write');
});

describe('M2 — source-backed requirement', () => {
  it.todo('requirement links to its upload');
  it.todo('participant confirms before planning');
  it.todo('unclear source is not guessed');
});

describe('M3 — first plan', () => {
  it.todo('plan uses the goal and confirmed requirement');
  it.todo('unknown requirement stays visible');
  it.todo('participant edits and approves the active version');
});

describe('M4 — privacy and recovery', () => {
  it.todo('another account cannot open records');
  it.todo('failed save keeps entry available');
  it.todo('approved plan reopens exactly or reports failure');
});
