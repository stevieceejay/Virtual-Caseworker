import { JourneyError } from './error.ts';

export function sourcePassageStatus(
  sourceText: string,
  passage: string,
  sourceNeedsClarification: boolean,
): 'NEEDS_CLARIFICATION' | 'AWAITING_PARTICIPANT_REVIEW' {
  const normalized = (value: string) => value.replace(/\s+/g, ' ').trim();
  if (!normalized(sourceText).includes(normalized(passage))) {
    throw new JourneyError('The selected wording must appear in the uploaded document.', 422);
  }
  const unreadable = /\[[^\]]*(?:illegible|unclear|missing)[^\]]*\]/i.test(passage);
  return sourceNeedsClarification || unreadable ? 'NEEDS_CLARIFICATION' : 'AWAITING_PARTICIPANT_REVIEW';
}
