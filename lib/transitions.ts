import { del } from '@vercel/blob';
import { db } from './db.ts';
import { JourneyError } from './error.ts';
import { emailTextFor } from './journey.ts';

const questions = [
  { key: 'strength', prompt: 'What strength would you like your plan to build on?' },
  { key: 'barrier', prompt: 'What might make your next step harder?' },
  { key: 'support', prompt: 'What support would help you move forward?' },
] as const;
type QuestionKey = (typeof questions)[number]['key'];

function validQuestion(key: unknown): key is QuestionKey {
  return typeof key === 'string' && questions.some((question) => question.key === key);
}

async function participantFor(userId: string) {
  return db().participant.upsert({
    where: { clerkUserId: userId },
    create: { clerkUserId: userId },
    update: {},
  });
}

export async function intakeFor(userId: string) {
  const participant = await db().participant.findUnique({
    where: { clerkUserId: userId },
    include: { intakeAnswers: true },
  });
  const answers = questions.map((question) => {
    const row = participant?.intakeAnswers.find((answer) => answer.questionKey === question.key);
    const stored = row?.answer as { text?: string } | null;
    return {
      ...question,
      text: typeof stored?.text === 'string' ? stored.text : '',
      skipCount: row?.skipCount ?? 0,
      confirmed: Boolean(row?.confirmedAt),
    };
  });
  return {
    answers,
    confirmed: answers.some((answer) => answer.text) && answers.every((answer) => !answer.text || answer.confirmed),
    nextQuestionKey: answers.find((answer) => !answer.text)?.key ?? null,
    // Exact skip explanations require the approved separate insights database.
    skipReasonCollectionAvailable: false,
  };
}

export async function saveIntakeAnswer(userId: string, rawKey: unknown, rawText: unknown) {
  if (!validQuestion(rawKey) || typeof rawText !== 'string') throw new JourneyError('Choose an intake question.', 400);
  const text = rawText.trim();
  if (text.length < 2 || text.length > 500) throw new JourneyError('Enter an answer between 2 and 500 characters.', 400);
  const participant = await participantFor(userId);
  return db().$transaction(async (tx) => {
    const previous = await tx.intakeAnswer.findUnique({
      where: { participantId_questionKey: { participantId: participant.id, questionKey: rawKey } },
    });
    if (JSON.stringify(previous?.answer) === JSON.stringify({ text })) return previous;
    const saved = await tx.intakeAnswer.upsert({
      where: { participantId_questionKey: { participantId: participant.id, questionKey: rawKey } },
      create: { participantId: participant.id, questionKey: rawKey, answer: { text } },
      update: { answer: { text }, confirmedAt: null },
    });
    if (previous) {
      const plans = await tx.planVersion.findMany({
        where: { participantId: participant.id, status: 'APPROVED' },
        include: { planGoals: true, planRequirements: true },
      });
      for (const plan of plans) {
        const content = plan.content as { intakeRefs?: { id: string }[] };
        if (content.intakeRefs?.some((ref) => ref.id === previous.id)) {
          await tx.planVersion.update({ where: { id: plan.id }, data: { status: 'NEEDS_REVIEW' } });
          const goalId = plan.planGoals[0]?.goalId;
          const requirementId = plan.planRequirements[0]?.requirementId;
          if (!goalId || !requirementId) continue;
          const [goal, requirement] = await Promise.all([
            tx.goal.findUnique({ where: { id: goalId } }),
            tx.requirement.findUnique({ where: { id: requirementId }, include: { sourceDocument: true } }),
          ]);
          if (goal?.state !== 'ACTIVE' || requirement?.status !== 'PARTICIPANT_CONFIRMED' ||
              requirement.sourceDocument.state !== 'ACTIVE') continue;
          const intake = await tx.intakeAnswer.findMany({ where: { participantId: participant.id, answer: { not: { equals: null } } } });
          const intakeSteps = intake.flatMap((answer) => {
            const value = (answer.answer as { text?: unknown } | null)?.text;
            if (typeof value !== 'string' || !value.trim()) return [];
            if (answer.questionKey === 'strength') return [`Build on your self-reported strength: ${value}`];
            if (answer.questionKey === 'barrier') return [`Plan around your self-reported barrier: ${value}`];
            if (answer.questionKey === 'support') return [`Consider the support you requested: ${value}`];
            return [];
          });
          const last = await tx.planVersion.findFirst({ where: { participantId: participant.id }, orderBy: { version: 'desc' } });
          await tx.planVersion.create({ data: {
            participantId: participant.id,
            version: (last?.version ?? 0) + 1,
            status: 'DRAFT',
            content: {
              steps: [
                `Choose a next action for your goal: ${goal.title}`,
                `Review your documented requirement: ${requirement.statement}`,
                ...intakeSteps,
              ],
              intakeRefs: intake.map((answer) => ({ id: answer.id, updatedAt: answer.updatedAt.toISOString() })),
            },
            planGoals: { create: { goalId } },
            planRequirements: { create: { requirementId } },
          } });
        }
      }
    }
    return saved;
  });
}

export async function skipIntakeQuestion(userId: string, rawKey: unknown) {
  if (!validQuestion(rawKey)) throw new JourneyError('Choose an intake question.', 400);
  const participant = await participantFor(userId);
  const answer = await db().intakeAnswer.upsert({
    where: { participantId_questionKey: { participantId: participant.id, questionKey: rawKey } },
    create: { participantId: participant.id, questionKey: rawKey, skipCount: 1 },
    update: { skipCount: { increment: 1 } },
  });
  return { skipCount: answer.skipCount, offerReason: answer.skipCount >= 3 };
}

export async function confirmIntake(userId: string) {
  const participant = await participantFor(userId);
  const count = await db().intakeAnswer.count({
    where: { participantId: participant.id, answer: { not: { equals: null } } },
  });
  if (!count) throw new JourneyError('Answer at least one question before confirming intake.', 409);
  await db().intakeAnswer.updateMany({
    where: { participantId: participant.id, answer: { not: { equals: null } } },
    data: { confirmedAt: new Date() },
  });
  return intakeFor(userId);
}

async function ownedSource(userId: string, sourceId: string) {
  const source = await db().sourceDocument.findFirst({
    where: { id: sourceId, participant: { clerkUserId: userId } },
  });
  if (!source) throw new JourneyError('Document not found.', 404);
  return source;
}

export async function replaceRequirement(userId: string, requirementId: string, rawPassage: unknown) {
  if (rawPassage !== null && typeof rawPassage !== 'string') throw new JourneyError('Enter replacement source wording or remove the extraction.', 400);
  const passage = typeof rawPassage === 'string' ? rawPassage.trim() : null;
  if (passage !== null && (passage.length < 12 || passage.length > 1500)) {
    throw new JourneyError('Select a replacement passage between 12 and 1500 characters.', 400);
  }
  const current = await db().requirement.findFirst({
    where: { id: requirementId, participant: { clerkUserId: userId } },
    include: { sourceDocument: true },
  });
  if (!current) throw new JourneyError('Requirement not found.', 404);
  if (current.sourceDocument.state !== 'ACTIVE' || current.status === 'CORRECTED' || current.status === 'SOURCE_REMOVED') {
    throw new JourneyError('This extraction cannot be changed.', 409);
  }
  if (passage) {
    const { text } = await emailTextFor(userId, current.sourceDocumentId);
    const normalize = (value: string) => value.replace(/\s+/g, ' ').trim();
    if (!normalize(text).includes(normalize(passage))) {
      throw new JourneyError('The replacement wording must appear in the uploaded document.', 422);
    }
  }
  return db().$transaction(async (tx) => {
    const corrected = await tx.requirement.updateMany({
      where: { id: current.id, status: current.status }, data: { status: 'CORRECTED' },
    });
    if (corrected.count !== 1) throw new JourneyError('This extraction changed. Reload it before correcting.', 409);
    const replacement = passage ? await tx.requirement.create({ data: {
      participantId: current.participantId,
      sourceDocumentId: current.sourceDocumentId,
      replacesRequirementId: current.id,
      claimKind: current.claimKind,
      statement: passage,
      status: /\[[^\]]*(?:illegible|unclear|missing)[^\]]*\]/i.test(passage)
        ? 'NEEDS_CLARIFICATION' : 'AWAITING_PARTICIPANT_REVIEW',
    } }) : null;
    const linked = await tx.planRequirement.findMany({ where: { requirementId: current.id }, select: { planVersionId: true } });
    await tx.planVersion.updateMany({
      where: { id: { in: linked.map((row) => row.planVersionId) }, status: 'APPROVED' },
      data: { status: 'NEEDS_REVIEW' },
    });
    return { correctedId: current.id, replacement };
  });
}

export async function trashDocument(userId: string, sourceId: string) {
  const source = await ownedSource(userId, sourceId);
  if (source.state !== 'ACTIVE') throw new JourneyError('Only an active document can move to Trash.', 409);
  const now = new Date();
  const purgeAfter = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  return db().$transaction(async (tx) => {
    const changed = await tx.sourceDocument.updateMany({
      where: { id: source.id, state: 'ACTIVE' },
      data: { state: 'TRASH', deletedAt: now, purgeAfter },
    });
    if (changed.count !== 1) throw new JourneyError('This document already changed. Reload it before deleting.', 409);
    const requirements = await tx.requirement.findMany({ where: { sourceDocumentId: source.id } });
    const ids = requirements.map((requirement) => requirement.id);
    await tx.requirement.updateMany({
      where: { sourceDocumentId: source.id, status: { not: 'CORRECTED' } },
      data: { status: 'SOURCE_REMOVED', participantReviewedAt: null },
    });
    if (ids.length) {
      const linked = await tx.planRequirement.findMany({ where: { requirementId: { in: ids } }, select: { planVersionId: true } });
      await tx.planVersion.updateMany({
        where: { id: { in: linked.map((row) => row.planVersionId) }, status: 'APPROVED' },
        data: { status: 'NEEDS_REVIEW' },
      });
    }
    await tx.changeEvent.create({ data: {
      participantId: source.participantId, entityKind: 'source', entityId: source.id,
      action: 'trashed', expiresAt: new Date(purgeAfter.getTime() + 90 * 24 * 60 * 60 * 1000),
    } });
    return tx.sourceDocument.findUniqueOrThrow({ where: { id: source.id } });
  });
}

export async function restoreDocument(userId: string, sourceId: string) {
  const source = await ownedSource(userId, sourceId);
  if (source.state !== 'TRASH' || !source.purgeAfter || source.purgeAfter <= new Date()) {
    throw new JourneyError('This document is no longer restorable.', 409);
  }
  const now = new Date();
  return db().$transaction(async (tx) => {
    const changed = await tx.sourceDocument.updateMany({
      where: { id: source.id, state: 'TRASH' },
      data: { state: 'ACTIVE', deletedAt: null, purgeAfter: null },
    });
    if (changed.count !== 1) throw new JourneyError('This document already changed. Reload it before restoring.', 409);
    const removed = await tx.requirement.findMany({ where: { sourceDocumentId: source.id, status: 'SOURCE_REMOVED' } });
    for (const requirement of removed) {
      const unclear = /\[[^\]]*(?:illegible|unclear|missing)[^\]]*\]/i.test(requirement.statement ?? '');
      await tx.requirement.update({
        where: { id: requirement.id },
        data: { status: unclear ? 'NEEDS_CLARIFICATION' : 'AWAITING_PARTICIPANT_REVIEW', participantReviewedAt: null },
      });
    }
    await tx.changeEvent.updateMany({
      where: { participantId: source.participantId, entityId: source.id, entityKind: 'source', action: 'trashed' },
      data: { expiresAt: new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000) },
    });
    await tx.changeEvent.create({ data: {
      participantId: source.participantId, entityKind: 'source', entityId: source.id,
      action: 'restored', expiresAt: new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000),
    } });
    return tx.sourceDocument.findUniqueOrThrow({ where: { id: source.id } });
  });
}

export async function purgeExpiredDocuments(now = new Date()) {
  const expired = await db().sourceDocument.findMany({ where: { state: 'TRASH', purgeAfter: { lte: now } } });
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  if (expired.length && !token) throw new Error('Private file storage is not configured.');
  for (const source of expired) {
    if (source.blobPath) await del(source.blobPath, { token });
    await db().$transaction(async (tx) => {
      const requirements = await tx.requirement.findMany({ where: { sourceDocumentId: source.id } });
      const linked = await tx.planRequirement.findMany({
        where: { requirementId: { in: requirements.map((requirement) => requirement.id) } },
        select: { planVersionId: true },
      });
      const plans = await tx.planVersion.findMany({ where: { id: { in: linked.map((row) => row.planVersionId) } } });
      for (const plan of plans) {
        const content = plan.content as { steps?: string[]; [key: string]: unknown };
        await tx.planVersion.update({ where: { id: plan.id }, data: {
          status: 'NEEDS_REVIEW',
          content: { ...content, steps: (content.steps ?? []).map((step) =>
            requirements.some((requirement) => requirement.statement && step.includes(requirement.statement))
              ? 'Content removed with deleted source.' : step),
          },
        } });
      }
      await tx.requirement.updateMany({ where: { sourceDocumentId: source.id }, data: { statement: null, status: 'SOURCE_REMOVED', participantReviewedAt: null } });
      await tx.sourceDocument.update({ where: { id: source.id, state: 'TRASH' }, data: {
        state: 'PURGED', filename: null, mimeType: null, blobPath: null, contentHash: null,
      } });
      await tx.changeEvent.create({ data: {
        participantId: source.participantId, entityKind: 'source', entityId: source.id,
        action: 'purged', expiresAt: new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000),
      } });
    });
  }
  return expired.length;
}
