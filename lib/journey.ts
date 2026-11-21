import { createHash, randomUUID } from 'node:crypto';
import { del, get, put } from '@vercel/blob';
import { db } from './db.ts';
import { JourneyError } from './error.ts';
import { createOrReplay, isUniqueConflict, requireMatchingRetry, requireRequestId } from './request-id.ts';
import { saveBlobAndRecord } from './storage.ts';

const maxEmailBytes = 2 * 1024 * 1024;

async function participantFor(userId: string) {
  return db().participant.upsert({
    where: { clerkUserId: userId },
    create: { clerkUserId: userId },
    update: {},
  });
}

async function loadParticipantState(userId: string) {
  return db().participant.findUnique({
    where: { clerkUserId: userId },
    include: {
      goals: { where: { state: 'ACTIVE' }, orderBy: { createdAt: 'asc' } },
      sources: { where: { state: { in: ['ACTIVE', 'TRASH'] } }, orderBy: { createdAt: 'desc' } },
      requirements: { orderBy: { createdAt: 'desc' } },
      plans: {
        orderBy: { version: 'desc' }, take: 5,
        include: {
          planGoals: true,
          planRequirements: { include: { requirement: { include: { sourceDocument: true } } } },
        },
      },
    },
  });
}

export async function stateFor(userId: string, load = loadParticipantState) {
  const participant = await load(userId);
  if (!participant) return { goals: [], documents: [], trashedDocuments: [], requirements: [], plans: [] };
  return {
    goals: participant.goals.map(({ id, title, isPriority }) => ({ id, title, isPriority })),
    documents: participant.sources.filter((source) => source.state === 'ACTIVE').map(({ id, filename, mimeType, createdAt }) => ({
      id, filename, mimeType, createdAt,
    })),
    trashedDocuments: participant.sources.filter((source) => source.state === 'TRASH').map(({ id, filename, purgeAfter }) => ({
      id, filename, purgeAfter, restorable: Boolean(purgeAfter && purgeAfter > new Date()),
    })),
    requirements: participant.requirements.map(({ id, sourceDocumentId, statement, status }) => ({
      id, sourceDocumentId, statement, status,
    })),
    plans: participant.plans.map(({ id, version, status, content, approvedAt, planGoals, planRequirements }) => ({
      id, version, status, content, approvedAt,
      goalId: planGoals[0]?.goalId ?? null,
      requirementId: planRequirements[0]?.requirementId ?? null,
      sourceFilename: planRequirements[0]?.requirement.sourceDocument.filename ?? null,
    })),
  };
}

export async function saveGoal(userId: string, rawTitle: unknown, rawRequestId: unknown = randomUUID()) {
  const title = typeof rawTitle === 'string' ? rawTitle.trim() : '';
  if (title.length < 3 || title.length > 160) {
    throw new JourneyError('Enter a goal between 3 and 160 characters.', 400);
  }
  const requestId = requireRequestId(rawRequestId);
  const participant = await participantFor(userId);
  return createOrReplay({
    findExisting: () => db().goal.findUnique({ where: { participantId_requestId: { participantId: participant.id, requestId } } }),
    matches: (existing) => existing.state === 'ACTIVE' && existing.title === title,
    create: () => db().goal.create({ data: { participantId: participant.id, title, requestId } }),
  });
}

export async function saveEmail(userId: string, file: File, rawRequestId: unknown = randomUUID()) {
  if (!file.name.toLowerCase().endsWith('.eml')) {
    throw new JourneyError('This first demo accepts email files (.eml).', 400);
  }
  if (file.size < 1 || file.size > maxEmailBytes) {
    throw new JourneyError('Choose an email file smaller than 2 MB.', 400);
  }
  const requestId = requireRequestId(rawRequestId);
  const participant = await participantFor(userId);
  const filename = file.name.split(/[\\/]/).at(-1)?.slice(0, 160) || 'uploaded-email.eml';
  const blobPath = `${participant.id}/${randomUUID()}.eml`;
  const body = Buffer.from(await file.arrayBuffer());
  const contentHash = createHash('sha256').update(body).digest('hex');
  return createOrReplay({
    findExisting: () => db().sourceDocument.findUnique({ where: { participantId_requestId: { participantId: participant.id, requestId } } }),
    matches: (existing) => existing.state === 'ACTIVE' && existing.filename === filename && existing.contentHash === contentHash,
    create: () => {
      const token = process.env.BLOB_READ_WRITE_TOKEN;
      if (!token) throw new Error('Private file storage is not configured.');
      return saveBlobAndRecord({
        upload: () => put(blobPath, body, {
          access: 'private', token, addRandomSuffix: false, contentType: 'message/rfc822',
        }),
        createRecord: () => db().sourceDocument.create({
          data: { participantId: participant.id, filename, mimeType: 'message/rfc822', blobPath, requestId, contentHash },
        }),
        removeUpload: () => del(blobPath, { token }),
      });
    },
  });
}

async function ownedSource(userId: string, sourceId: string) {
  const source = await db().sourceDocument.findFirst({
    where: { id: sourceId, state: 'ACTIVE', participant: { clerkUserId: userId } },
  });
  if (!source?.blobPath) throw new JourneyError('Document not found.', 404);
  return source;
}

export async function emailTextFor(userId: string, sourceId: string) {
  const source = await ownedSource(userId, sourceId);
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  if (!token) throw new Error('Private file storage is not configured.');
  const blob = await get(source.blobPath!, { access: 'private', token });
  if (!blob) throw new JourneyError('Document could not be opened.', 404);
  const raw = await new Response(blob.stream).text();
  const divider = raw.search(/\r?\n\r?\n/);
  const body = divider >= 0 ? raw.slice(divider).trim() : raw.trim();
  return { filename: source.filename, text: body };
}

export async function selectRequirement(userId: string, sourceId: unknown, rawPassage: unknown, rawRequestId: unknown = randomUUID()) {
  if (typeof sourceId !== 'string' || typeof rawPassage !== 'string') {
    throw new JourneyError('Choose a document passage.', 400);
  }
  const passage = rawPassage.trim();
  if (passage.length < 12 || passage.length > 1500) {
    throw new JourneyError('Select a passage between 12 and 1500 characters.', 400);
  }
  const requestId = requireRequestId(rawRequestId);
  const participant = await participantFor(userId);
  const findExisting = () => db().requirement.findUnique({
    where: { participantId_requestId: { participantId: participant.id, requestId } },
  });
  const existing = await findExisting();
  if (existing) {
    requireMatchingRetry(existing.sourceDocumentId === sourceId && existing.statement === passage &&
      existing.status !== 'CORRECTED' && existing.status !== 'SOURCE_REMOVED');
    return existing;
  }
  const source = await ownedSource(userId, sourceId);
  const { text } = await emailTextFor(userId, source.id);
  const normalized = (value: string) => value.replace(/\s+/g, ' ').trim();
  if (!normalized(text).includes(normalized(passage))) {
    throw new JourneyError('The selected wording must appear in the uploaded document.', 422);
  }
  const unclear = /\[[^\]]*(?:illegible|unclear|missing)[^\]]*\]/i.test(passage);
  return createOrReplay({
    findExisting,
    matches: (saved) => saved.sourceDocumentId === source.id && saved.statement === passage &&
      saved.status !== 'CORRECTED' && saved.status !== 'SOURCE_REMOVED',
    create: () => db().requirement.create({
      data: {
        participantId: source.participantId,
        sourceDocumentId: source.id,
        statement: passage,
        requestId,
        status: unclear ? 'NEEDS_CLARIFICATION' : 'AWAITING_PARTICIPANT_REVIEW',
      },
    }),
  });
}

export async function confirmRequirement(userId: string, requirementId: string) {
  const requirement = await db().requirement.findFirst({
    where: { id: requirementId, participant: { clerkUserId: userId } },
    include: { sourceDocument: true },
  });
  if (!requirement) throw new JourneyError('Requirement not found.', 404);
  if (requirement.sourceDocument.state === 'ACTIVE' && requirement.status === 'PARTICIPANT_CONFIRMED') {
    return requirement;
  }
  if (requirement.sourceDocument.state !== 'ACTIVE' ||
      requirement.status !== 'AWAITING_PARTICIPANT_REVIEW') {
    throw new JourneyError('This passage needs clarification or a new source.', 409);
  }
  return db().requirement.update({
    where: { id: requirement.id },
    data: { status: 'PARTICIPANT_CONFIRMED', participantReviewedAt: new Date() },
  });
}

export async function draftPlan(userId: string, goalId: unknown, requirementId: unknown, rawRequestId: unknown = randomUUID()) {
  if (typeof goalId !== 'string' || typeof requirementId !== 'string') {
    throw new JourneyError('Choose a goal and confirmed requirement.', 400);
  }
  const requestId = requireRequestId(rawRequestId);
  const participant = await participantFor(userId);
  const findExisting = () => db().planVersion.findUnique({
    where: { participantId_requestId: { participantId: participant.id, requestId } },
    include: { planGoals: true, planRequirements: true },
  });
  const existing = await findExisting();
  if (existing) {
    requireMatchingRetry(existing.status === 'DRAFT' && existing.planGoals.some((link) => link.goalId === goalId) &&
      existing.planRequirements.some((link) => link.requirementId === requirementId));
    return existing;
  }
  const [goal, requirement] = await Promise.all([
    db().goal.findFirst({ where: { id: goalId, participantId: participant.id, state: 'ACTIVE' } }),
    db().requirement.findFirst({
      where: { id: requirementId, participantId: participant.id },
      include: { sourceDocument: true },
    }),
  ]);
  if (!goal || !requirement) throw new JourneyError('Goal or requirement not found.', 404);
  if (requirement.status !== 'PARTICIPANT_CONFIRMED' ||
      requirement.sourceDocument.state !== 'ACTIVE') {
    throw new JourneyError('Review the source requirement before planning.', 409);
  }
  const last = await db().planVersion.findFirst({
    where: { participantId: participant.id }, orderBy: { version: 'desc' },
  });
  const intake = await db().intakeAnswer.findMany({
    where: { participantId: participant.id, confirmedAt: { not: null } },
  });
  const intakeSteps = intake.flatMap((answer) => {
    const text = (answer.answer as { text?: unknown } | null)?.text;
    if (typeof text !== 'string' || !text.trim()) return [];
    if (answer.questionKey === 'strength') return [`Build on your self-reported strength: ${text}`];
    if (answer.questionKey === 'barrier') return [`Plan around your self-reported barrier: ${text}`];
    if (answer.questionKey === 'support') return [`Consider the support you requested: ${text}`];
    return [];
  });
  return createOrReplay({
    findExisting,
    matches: (saved) => saved.status === 'DRAFT' && saved.planGoals.some((link) => link.goalId === goal.id) &&
      saved.planRequirements.some((link) => link.requirementId === requirement.id),
    create: () => db().planVersion.create({
      data: {
        participantId: participant.id,
        requestId,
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
        planGoals: { create: { goalId: goal.id } },
        planRequirements: { create: { requirementId: requirement.id } },
      },
      include: { planGoals: true, planRequirements: true },
    }),
  });
}

export async function approvePlan(userId: string, planId: string, rawSteps: unknown, rawRequestId: unknown = randomUUID()) {
  const steps = Array.isArray(rawSteps) ? rawSteps : [];
  if (steps.length < 1 || steps.length > 10 ||
      !steps.every((step) => typeof step === 'string' && step.trim().length >= 3 && step.length <= 500)) {
    throw new JourneyError('Review each plan step before approving.', 400);
  }
  const requestId = requireRequestId(rawRequestId);
  const normalizedSteps = steps.map((step: string) => step.trim());
  const plan = await db().planVersion.findFirst({
    where: { id: planId, participant: { clerkUserId: userId } },
    include: {
      planGoals: { include: { goal: true } },
      planRequirements: { include: { requirement: { include: { sourceDocument: true } } } },
    },
  });
  if (!plan) throw new JourneyError('Plan not found.', 404);
  if (plan.approvalRequestId === requestId && plan.status === 'APPROVED') {
    requireMatchingRetry(JSON.stringify((plan.content as { steps?: string[] }).steps) === JSON.stringify(normalizedSteps));
    return plan;
  }
  if (plan.status !== 'DRAFT') throw new JourneyError('Only a draft can be approved.', 409);
  if (plan.approvalRequestId) throw new JourneyError('This plan has already been approved.', 409);
  if (!plan.planGoals.length || !plan.planRequirements.length ||
      plan.planGoals.some(({ goal }) => goal.state !== 'ACTIVE') ||
      plan.planRequirements.some(({ requirement }) =>
        requirement.status !== 'PARTICIPANT_CONFIRMED' || requirement.sourceDocument.state !== 'ACTIVE')) {
    throw new JourneyError('The goal or document needs review before this plan can be approved.', 409);
  }
  const intakeRefs = (plan.content as { intakeRefs?: { id: string; updatedAt: string }[] }).intakeRefs ?? [];
  if (intakeRefs.length) {
    const currentAnswers = await db().intakeAnswer.findMany({
      where: { participantId: plan.participantId, id: { in: intakeRefs.map((ref) => ref.id) } },
    });
    if (currentAnswers.length !== intakeRefs.length || intakeRefs.some((ref) =>
      currentAnswers.find((answer) => answer.id === ref.id)?.updatedAt.toISOString() !== ref.updatedAt)) {
      throw new JourneyError('Intake changed after this draft. Review a new draft before approving.', 409);
    }
  }
  try {
    return await db().$transaction(async (tx) => {
    await tx.planVersion.updateMany({
      where: { participantId: plan.participantId, status: 'APPROVED' },
      data: { status: 'NEEDS_REVIEW' },
    });
    return tx.planVersion.update({
      where: { id: plan.id, status: 'DRAFT' },
      data: { status: 'APPROVED', approvalRequestId: requestId, approvedAt: new Date(), content: { ...(plan.content as object), steps: normalizedSteps } },
    });
    });
  } catch (error) {
    if (isUniqueConflict(error) || (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2025')) {
      const saved = await db().planVersion.findFirst({ where: { id: plan.id, participantId: plan.participantId } });
      if (saved?.approvalRequestId === requestId && saved.status === 'APPROVED') {
        requireMatchingRetry(JSON.stringify((saved.content as { steps?: string[] }).steps) === JSON.stringify(normalizedSteps));
        return saved;
      }
    }
    throw error;
  }
}
