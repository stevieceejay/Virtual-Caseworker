import { describe, expect, it } from 'vitest';
import { sourcePassageStatus } from '@/lib/source-passage-guard';

describe('source passage guard', () => {
  it('allows exact source wording to await participant review', () => {
    expect(sourcePassageStatus(
      'Please attend orientation on December 3 at 10:00 AM.',
      'Please attend orientation on December 3 at 10:00 AM.',
      false,
    )).toBe('AWAITING_PARTICIPANT_REVIEW');
  });

  it('rejects an invented date absent from the uploaded words', () => {
    expect(() => sourcePassageStatus(
      'Please attend orientation on December 3 at 10:00 AM.',
      'Please attend orientation on December 4 at 10:00 AM.',
      false,
    )).toThrow('The selected wording must appear in the uploaded document.');
  });

  it('keeps an unreadable field unclear even when the passage is copied exactly', () => {
    expect(sourcePassageStatus('Attend [illegible] sessions.', 'Attend [illegible] sessions.', false))
      .toBe('NEEDS_CLARIFICATION');
  });

  it('keeps a source flagged as unclear from supporting a confirmed requirement', () => {
    expect(sourcePassageStatus('Please attend orientation.', 'Please attend orientation.', true))
      .toBe('NEEDS_CLARIFICATION');
  });

  it('tolerates whitespace differences without changing source words', () => {
    expect(sourcePassageStatus('Please attend\norientation.', 'Please  attend orientation.', false))
      .toBe('AWAITING_PARTICIPANT_REVIEW');
  });
});
