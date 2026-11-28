import pack from '../data/document-reference-pack.json' with { type: 'json' };
import { documentKind, readDocumentText, type DocumentKind } from './document-text.ts';

export type ReviewedExample = {
  id: string;
  kind: DocumentKind;
  requiredPhrases: string[];
  excludedPhrases?: string[];
};
export type ReadingRoute = {
  status: 'LEGACY' | 'FAMILIAR_CLEAR' | 'HUMAN_REVIEW_PENDING';
  reason: string | null;
  referenceId: string | null;
};

const normalize = (value: string) => value.toLocaleLowerCase('en-US').replace(/\s+/g, ' ').trim();
const unclearText = /\[(?:[^\]]*\b(?:unclear|illegible|missing|unknown)\b[^\]]*)\]|\b(?:cannot read|can't read|unreadable)\b/i;

export function readingReviewEnabled() {
  return process.env.VC_DOCUMENT_REVIEW_MODE === 'fictional';
}

/** Fictional reference pack starts empty; user examples need review before entering it. */
export function routeDocumentReading(
  kind: DocumentKind,
  text: string,
  needsClarification: boolean,
  examples: ReviewedExample[] = pack.reviewedExamples as ReviewedExample[],
): ReadingRoute {
  if (!readingReviewEnabled()) return { status: 'LEGACY', reason: null, referenceId: null };
  if (needsClarification || text.trim().length < 12 || unclearText.test(text) || /[☐☒□■]|_{3,}/.test(text)) {
    return { status: 'HUMAN_REVIEW_PENDING', reason: 'Relevant words may be unclear.', referenceId: null };
  }
  const normalized = normalize(text);
  const matches = examples.filter((item) => item.kind === kind && item.requiredPhrases.length >= 2 &&
    item.requiredPhrases.every((phrase) => phrase.trim().length >= 8 && normalized.includes(normalize(phrase))) &&
    !(item.excludedPhrases ?? []).some((phrase) => normalized.includes(normalize(phrase))));
  if (matches.length !== 1) return {
    status: 'HUMAN_REVIEW_PENDING',
    reason: matches.length ? 'More than one reviewed example matches.' : 'No reviewed example clearly matches.',
    referenceId: null,
  };
  return { status: 'FAMILIAR_CLEAR', reason: null, referenceId: matches[0].id };
}

export async function routeUploadedDocument(filename: string, body: Buffer): Promise<ReadingRoute> {
  if (!readingReviewEnabled()) return { status: 'LEGACY', reason: null, referenceId: null };
  try {
    const kind = documentKind(filename);
    const extracted = await readDocumentText(kind, body);
    return routeDocumentReading(kind, extracted.text, extracted.needsClarification);
  } catch {
    return { status: 'HUMAN_REVIEW_PENDING', reason: 'The file could not be read clearly.', referenceId: null };
  }
}

export function readingMaySupportPlan(status: string) {
  return !readingReviewEnabled() || status === 'FAMILIAR_CLEAR' || status === 'HUMAN_REVIEWED';
}
