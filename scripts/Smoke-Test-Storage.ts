import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { config } from 'dotenv';
import { PrismaNeon } from '@prisma/adapter-neon';
import { PrismaClient } from '../generated/prisma/client.ts';
import { del, get, put } from '@vercel/blob';

config({ path: '.env.local', quiet: true });

const direct = process.env.DIRECT_URL;
const pooled = process.env.DATABASE_URL;
const blobToken = process.env.BLOB_READ_WRITE_TOKEN;
const testHost = 'ep-small-waterfall-bfwdylmo';

if (!direct || !pooled || !blobToken) {
  throw new Error('The isolated database and private Blob development settings are required.');
}
if (
  !new URL(direct).hostname.startsWith(`${testHost}.`) ||
  !new URL(pooled).hostname.startsWith(`${testHost}-pooler.`)
) {
  throw new Error('Storage smoke test refuses to run outside the isolated fictional-data branch.');
}

const prisma = new PrismaClient({ adapter: new PrismaNeon({ connectionString: pooled }) });
const runId = randomUUID();
const blobPath = `fictional-smoke/${runId}.eml`;
const fixturePath = fileURLToPath(
  new URL('../../outputs/fixtures/Day4_Clear_Program_Notice.eml', import.meta.url),
);

let participantId: string | undefined;
let uploaded = false;

try {
  const fixture = await readFile(fixturePath);
  await put(blobPath, fixture, {
    access: 'private',
    token: blobToken,
    addRandomSuffix: false,
    contentType: 'message/rfc822',
  });
  uploaded = true;

  const privateRead = await get(blobPath, { access: 'private', token: blobToken });
  if (!privateRead || (await new Response(privateRead.stream).text()) !== fixture.toString()) {
    throw new Error('Private Blob read did not return the fictional upload.');
  }

  const participant = await prisma.participant.create({
    data: { clerkUserId: `fictional-smoke-${runId}` },
  });
  participantId = participant.id;

  const goal = await prisma.goal.create({
    data: { participantId, title: 'Prepare for a job interview', isPriority: true },
  });
  const source = await prisma.sourceDocument.create({
    data: {
      participantId,
      filename: 'Day4_Clear_Program_Notice.eml',
      mimeType: 'message/rfc822',
      blobPath,
    },
  });
  const requirement = await prisma.requirement.create({
    data: {
      participantId,
      sourceDocumentId: source.id,
      statement: 'Attend the fictional Job Readiness orientation on December 4, 2026.',
      status: 'PARTICIPANT_CONFIRMED',
      participantReviewedAt: new Date(),
    },
  });
  const plan = await prisma.planVersion.create({
    data: {
      participantId,
      version: 1,
      status: 'APPROVED',
      approvedAt: new Date(),
      content: { steps: ['Prepare interview questions', 'Attend the documented orientation'] },
      planGoals: { create: [{ goalId: goal.id }] },
      planRequirements: { create: [{ requirementId: requirement.id }] },
    },
  });

  const saved = await prisma.planVersion.findUniqueOrThrow({
    where: { id: plan.id },
    include: {
      planGoals: { include: { goal: true } },
      planRequirements: { include: { requirement: { include: { sourceDocument: true } } } },
    },
  });
  if (
    saved.planGoals[0]?.goal.title !== goal.title ||
    saved.planRequirements[0]?.requirement.sourceDocument.blobPath !== blobPath ||
    saved.status !== 'APPROVED'
  ) {
    throw new Error('Fictional plan, goal, and source link did not round-trip.');
  }

  console.log('PASS: fictional database records and source links round-tripped.');
  console.log('PASS: private development Blob upload and authenticated read succeeded.');
} finally {
  if (participantId) {
    await prisma.$transaction([
      prisma.planRequirement.deleteMany({ where: { planVersion: { participantId } } }),
      prisma.planGoal.deleteMany({ where: { planVersion: { participantId } } }),
      prisma.planVersion.deleteMany({ where: { participantId } }),
      prisma.requirement.deleteMany({ where: { participantId } }),
      prisma.sourceDocument.deleteMany({ where: { participantId } }),
      prisma.goal.deleteMany({ where: { participantId } }),
      prisma.participant.deleteMany({ where: { id: participantId } }),
    ]);
  }
  await prisma.$disconnect();
  if (uploaded) {
    await del(blobPath, { token: blobToken });
    const afterDelete = await get(blobPath, { access: 'private', token: blobToken, useCache: false });
    if (afterDelete !== null) {
      throw new Error('Fictional Blob remained readable after deletion.');
    }
    console.log('PASS: fictional private Blob deleted from live storage.');
  }
}
