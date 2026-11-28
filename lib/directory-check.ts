import { db } from './db.ts';
import { JourneyError } from './error.ts';
import { reviewDocumentCopy } from './human-reading-review.ts';
import { officialDirectories } from '../data/official-directories.ts';

export type DirectoryCheckInput = {
  directoryId: string;
  claimedIssuer: string;
  claimedOfficial?: string;
  documentDate?: string;
  result: 'MATCH' | 'MISMATCH' | 'NOT_PUBLICLY_CHECKABLE';
  note: string;
};

export function validateDirectoryCheck(raw: unknown): DirectoryCheckInput & { parsedDocumentDate: Date | null } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new JourneyError('Complete the source-check worksheet.', 400);
  const item = raw as Record<string, unknown>;
  const directoryId = typeof item.directoryId === 'string' ? item.directoryId : '';
  const claimedIssuer = typeof item.claimedIssuer === 'string' ? item.claimedIssuer.trim() : '';
  const claimedOfficial = typeof item.claimedOfficial === 'string' ? item.claimedOfficial.trim() : '';
  const documentDate = typeof item.documentDate === 'string' ? item.documentDate : '';
  const result = item.result;
  const note = typeof item.note === 'string' ? item.note.trim() : '';
  if (!officialDirectories.some((directory) => directory.id === directoryId)) throw new JourneyError('Choose an official directory from the list.', 400);
  if (claimedIssuer.length < 3 || claimedIssuer.length > 160) throw new JourneyError('Enter the source claimed on the document (3–160 characters).', 400);
  if (claimedOfficial.length > 160) throw new JourneyError('Keep the named official to 160 characters or fewer.', 400);
  if (result !== 'MATCH' && result !== 'MISMATCH' && result !== 'NOT_PUBLICLY_CHECKABLE') throw new JourneyError('Choose a directory-check result.', 400);
  if (note.length < 10 || note.length > 500) throw new JourneyError('Record what the directory did or could not show (10–500 characters).', 400);
  let parsedDocumentDate: Date | null = null;
  if (documentDate) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(documentDate)) throw new JourneyError('Use a valid document date.', 400);
    parsedDocumentDate = new Date(`${documentDate}T00:00:00.000Z`);
    if (Number.isNaN(parsedDocumentDate.getTime()) || parsedDocumentDate.toISOString().slice(0, 10) !== documentDate) {
      throw new JourneyError('Use a valid document date.', 400);
    }
  }
  return { directoryId, claimedIssuer, claimedOfficial, documentDate, result, note, parsedDocumentDate };
}

export async function saveDirectoryCheck(reviewerId: string, sourceId: string, raw: unknown) {
  const input = validateDirectoryCheck(raw);
  const { source } = await reviewDocumentCopy(reviewerId, sourceId);
  return db().$transaction(async (tx) => {
    const updated = await tx.sourceDocument.updateMany({
      where: { id: source.id, state: 'ACTIVE', readingReviewStatus: 'HUMAN_REVIEW_PENDING', readingReviewConsentAt: { not: null } },
      data: {
        directoryId: input.directoryId, directoryClaimedIssuer: input.claimedIssuer,
        directoryClaimedOfficial: input.claimedOfficial || null, directoryDocumentDate: input.parsedDocumentDate,
        directoryCheckResult: input.result, directoryCheckNote: input.note,
        directoryCheckedAt: new Date(), directoryReviewerId: reviewerId,
      },
    });
    if (updated.count !== 1) throw new JourneyError('Reviewer access changed. Reload the document.', 409);
    await tx.changeEvent.create({ data: { participantId: source.participantId, entityKind: 'source', entityId: source.id,
      action: 'directory-check-recorded', expiresAt: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000) } });
    return tx.sourceDocument.findUniqueOrThrow({ where: { id: source.id }, select: {
      id: true, directoryId: true, directoryClaimedIssuer: true, directoryClaimedOfficial: true,
      directoryDocumentDate: true, directoryCheckResult: true, directoryCheckNote: true,
      directoryCheckedAt: true, directoryReviewerId: true,
    } });
  });
}
