import { randomUUID } from 'node:crypto';
import { config } from 'dotenv';

config({ path: '.env.local', quiet: true });

const expectedHost = 'ep-orange-heart-bfb8hoei';
if (!process.env.DATABASE_URL || !process.env.DIRECT_URL ||
    !new URL(process.env.DATABASE_URL).hostname.startsWith(`${expectedHost}-pooler.`) ||
    !new URL(process.env.DIRECT_URL).hostname.startsWith(`${expectedHost}.`)) {
  throw new Error('Floor resume check refuses to run outside the isolated fictional-data branch.');
}

const { db } = await import('../lib/db.ts');
const { intakeFor, saveIntakeAnswer } = await import('../lib/transitions.ts');
const userId = `fictional-floor-resume-${randomUUID()}`;

try {
  if ((await intakeFor(userId)).nextQuestionKey !== 'strength') throw new Error('Fresh intake did not start at strength.');
  await saveIntakeAnswer(userId, 'strength', 'I can practice with a fictional friend.');
  if ((await intakeFor(userId)).nextQuestionKey !== 'barrier') throw new Error('Intake did not resume at barrier.');
  await saveIntakeAnswer(userId, 'barrier', 'The fictional bus route is unfamiliar.');
  const reopened = await intakeFor(userId);
  if (reopened.nextQuestionKey !== 'support' ||
      reopened.answers.find((answer) => answer.key === 'strength')?.text !== 'I can practice with a fictional friend.' ||
      reopened.answers.find((answer) => answer.key === 'barrier')?.text !== 'The fictional bus route is unfamiliar.' ||
      reopened.answers.find((answer) => answer.key === 'support')?.text) {
    throw new Error('Reopened intake lost answers or did not show the next unanswered question.');
  }
  console.log('PASS: fictional intake reopened at the third unanswered question with the first two exact answers retained.');
} finally {
  const participant = await db().participant.findUnique({ where: { clerkUserId: userId } });
  if (participant) {
    await db().$transaction([
      db().intakeAnswer.deleteMany({ where: { participantId: participant.id } }),
      db().changeEvent.deleteMany({ where: { participantId: participant.id } }),
      db().participant.deleteMany({ where: { id: participant.id } }),
    ]);
  }
  await db().$disconnect();
}
