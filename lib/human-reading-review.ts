import { createHash } from 'node:crypto';
import { get } from '@vercel/blob';
import { db } from './db.ts';
import { documentKind, readDocumentText } from './document-text.ts';
import { readingReviewEnabled } from './document-reading-route.ts';
import { JourneyError } from './error.ts';
import { sourceClaimSuggestions } from './source-claim-suggestions.ts';

export function requireReadingReviewer(userId: string) {
  const allowed = (process.env.VC_REVIEWER_CLERK_USER_IDS ?? '').split(',').map((id) => id.trim()).filter(Boolean);
  if (!readingReviewEnabled() || !allowed.includes(userId)) throw new JourneyError('Reviewer access is not available.', 403);
  return userId;
}

async function pendingSource(reviewerId: string, sourceId: string) {
  requireReadingReviewer(reviewerId);
  const source = await db().sourceDocument.findFirst({
    where: { id: sourceId, state: 'ACTIVE', readingReviewStatus: 'HUMAN_REVIEW_PENDING', readingReviewConsentAt: { not: null } },
    include: { participant: { select: { clerkUserId: true } } },
  });
  if (!source || source.participant.clerkUserId === reviewerId) throw new JourneyError('Review document not found.', 404);
  return source;
}

export async function readingReviewQueue(reviewerId: string) {
  requireReadingReviewer(reviewerId);
  const sources = await db().sourceDocument.findMany({
    where: { state: 'ACTIVE', readingReviewStatus: 'HUMAN_REVIEW_PENDING', readingReviewConsentAt: { not: null },
      participant: { clerkUserId: { not: reviewerId } } },
    orderBy: { createdAt: 'asc' }, take: 30,
    select: { id: true, filename: true, mimeType: true, createdAt: true, readingRouteReason: true, clarificationNote: true },
  });
  return { documents: sources };
}

export async function grantReadingReviewAccess(participantUserId: string, sourceId: string) {
  if (!readingReviewEnabled()) throw new JourneyError('Reading review is not available.', 409);
  const source = await db().sourceDocument.findFirst({
    where: { id: sourceId, state: 'ACTIVE', participant: { clerkUserId: participantUserId } },
  });
  if (!source) throw new JourneyError('Document not found.', 404);
  if (source.readingReviewStatus !== 'HUMAN_REVIEW_PENDING') throw new JourneyError('This document is not waiting for a human reading check.', 409);
  if (source.readingReviewConsentAt) return { id: source.id, readingReviewConsentAt: source.readingReviewConsentAt };
  const updated = await db().sourceDocument.update({ where: { id: source.id }, data: { readingReviewConsentAt: new Date() } });
  return { id: updated.id, readingReviewConsentAt: updated.readingReviewConsentAt };
}

export async function revokeReadingReviewAccess(participantUserId: string, sourceId: string) {
  const source = await db().sourceDocument.findFirst({
    where: { id: sourceId, state: 'ACTIVE', participant: { clerkUserId: participantUserId } },
  });
  if (!source) throw new JourneyError('Document not found.', 404);
  if (source.readingReviewStatus !== 'HUMAN_REVIEW_PENDING') throw new JourneyError('This review is no longer pending.', 409);
  const updated = await db().sourceDocument.update({ where: { id: source.id }, data: { readingReviewConsentAt: null } });
  return { id: updated.id, readingReviewConsentAt: null };
}

export async function reviewDocumentCopy(reviewerId: string, sourceId: string) {
  const source = await pendingSource(reviewerId, sourceId);
  if (!source.blobPath) throw new JourneyError('Review document not found.', 404);
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  if (!token) throw new JourneyError('Private file storage is not available.', 503);
  const blob = await get(source.blobPath, { access: 'private', token, useCache: false });
  if (!blob) throw new JourneyError('The original document is unavailable.', 404);
  const raw = Buffer.from(await new Response(blob.stream).arrayBuffer());
  if (source.contentHash && createHash('sha256').update(raw).digest('hex') !== source.contentHash) {
    throw new JourneyError('The original document changed. Review is blocked.', 409);
  }
  return { source, raw };
}

export async function readingReviewDetails(reviewerId: string, sourceId: string) {
  const { source, raw } = await reviewDocumentCopy(reviewerId, sourceId);
  let extractedText = '';
  let needsClarification = true;
  try {
    const extracted = await readDocumentText(documentKind(source.filename || ''), raw);
    extractedText = extracted.text;
    needsClarification = extracted.needsClarification;
  } catch { /* The reviewer can ask for a clearer copy. */ }
  return { id: source.id, filename: source.filename, mimeType: source.mimeType,
    readingRouteReason: source.readingRouteReason, clarificationNote: source.clarificationNote,
    extractedText, needsClarification, sourceClaimSuggestions: sourceClaimSuggestions(extractedText),
    directoryId: source.directoryId, directoryClaimedIssuer: source.directoryClaimedIssuer,
    directoryClaimedOfficial: source.directoryClaimedOfficial,
    directoryDocumentDate: source.directoryDocumentDate?.toISOString().slice(0, 10) ?? null,
    directoryCheckResult: source.directoryCheckResult, directoryCheckNote: source.directoryCheckNote,
    directoryCheckedAt: source.directoryCheckedAt };
}

export async function decideReadingReview(reviewerId: string, sourceId: string,
  rawDecision: unknown, rawText: unknown, rawReason: unknown) {
  const source = await pendingSource(reviewerId, sourceId);
  if (rawDecision !== 'CONFIRM_READING' && rawDecision !== 'REQUEST_CLEARER_COPY') {
    throw new JourneyError('Choose a reading-review decision.', 400);
  }
  const text = typeof rawText === 'string' ? rawText.trim() : '';
  const reason = typeof rawReason === 'string' ? rawReason.trim() : '';
  if (reason.length < 5 || reason.length > 500) throw new JourneyError('Record a review reason between 5 and 500 characters.', 400);
  if (rawDecision === 'CONFIRM_READING' && (text.length < 12 || text.length > 100_000)) {
    throw new JourneyError('Review the source wording before confirming it.', 400);
  }
  if (rawDecision === 'REQUEST_CLEARER_COPY' && text) throw new JourneyError('Do not save wording from a rejected reading.', 400);
  await reviewDocumentCopy(reviewerId, sourceId);
  return db().$transaction(async (tx) => {
    const changed = await tx.sourceDocument.updateMany({
      where: { id: source.id, state: 'ACTIVE', readingReviewStatus: 'HUMAN_REVIEW_PENDING',
        readingReviewConsentAt: { not: null } },
      data: rawDecision === 'CONFIRM_READING' ? {
        readingReviewStatus: 'HUMAN_REVIEWED', reviewedText: text, readingReviewedAt: new Date(),
        readingReviewerId: reviewerId, readingReviewReason: reason, clarificationRequestedAt: null,
      } : {
        readingReviewStatus: 'HUMAN_REVIEW_REJECTED', reviewedText: null, readingReviewedAt: new Date(),
        readingReviewerId: reviewerId, readingReviewReason: reason,
        directoryCheckResult: null, directoryId: null, directoryClaimedIssuer: null,
        directoryClaimedOfficial: null, directoryDocumentDate: null, directoryCheckNote: null,
        directoryCheckedAt: null, directoryReviewerId: null,
      },
    });
    if (changed.count !== 1) throw new JourneyError('This document changed. Reload the review queue.', 409);
    const requirements = await tx.requirement.findMany({
      where: { sourceDocumentId: source.id, status: { in: ['NEEDS_CLARIFICATION', 'AWAITING_PARTICIPANT_REVIEW', 'PARTICIPANT_CONFIRMED'] } },
    });
    const normalized = (value: string) => value.replace(/\s+/g, ' ').trim();
    for (const requirement of requirements) {
      const matched = rawDecision === 'CONFIRM_READING' && requirement.statement &&
        normalized(text).includes(normalized(requirement.statement)) &&
        !/\[[^\]]*(?:unclear|illegible|missing)[^\]]*\]/i.test(requirement.statement);
      await tx.requirement.update({ where: { id: requirement.id }, data: {
        status: matched ? 'AWAITING_PARTICIPANT_REVIEW' : 'NEEDS_CLARIFICATION', participantReviewedAt: null,
      } });
    }
    const linked = await tx.planRequirement.findMany({
      where: { requirementId: { in: requirements.map((item) => item.id) } }, select: { planVersionId: true },
    });
    await tx.planVersion.updateMany({
      where: { id: { in: linked.map((item) => item.planVersionId) }, status: 'APPROVED' },
      data: { status: 'NEEDS_REVIEW' },
    });
    await tx.changeEvent.create({ data: { participantId: source.participantId, entityKind: 'source', entityId: source.id,
      action: rawDecision === 'CONFIRM_READING' ? 'reading-reviewed' : 'reading-rejected',
      expiresAt: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000) } });
    return tx.sourceDocument.findUniqueOrThrow({ where: { id: source.id }, select: {
      id: true, readingReviewStatus: true, readingReviewedAt: true, readingReviewerId: true,
    } });
  });
}
