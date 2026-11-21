import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { del, list } from '@vercel/blob';
import { config } from 'dotenv';

config({ path: '.env.local', quiet: true });

const expectedHost = 'ep-small-waterfall-bfwdylmo';
if (!process.env.DATABASE_URL || !process.env.DIRECT_URL ||
    !new URL(process.env.DATABASE_URL).hostname.startsWith(`${expectedHost}-pooler.`) ||
    !new URL(process.env.DIRECT_URL).hostname.startsWith(`${expectedHost}.`)) {
  throw new Error('Journey check refuses to run outside the isolated fictional-data branch.');
}

const { db } = await import('../lib/db.ts');
const {
  approvePlan, confirmRequirement, draftPlan, emailTextFor,
  saveEmail, saveGoal, selectRequirement, stateFor,
} = await import('../lib/journey.ts');
const {
  confirmIntake, intakeFor, purgeExpiredDocuments, replaceRequirement,
  restoreDocument, saveIntakeAnswer, skipIntakeQuestion, trashDocument,
} = await import('../lib/transitions.ts');

const runId = randomUUID();
const userA = `fictional-a-${runId}`;
const userB = `fictional-b-${runId}`;
const blobPaths: string[] = [];

async function expectStatus(action: () => Promise<unknown>, status: number) {
  try { await action(); }
  catch (error) {
    if (typeof error === 'object' && error !== null && 'status' in error && error.status === status) return;
    throw error;
  }
  throw new Error(`Expected rejection with status ${status}.`);
}

try {
  const clear = await readFile(fileURLToPath(new URL('../../outputs/fixtures/Day4_Clear_Program_Notice.eml', import.meta.url)));
  const unclear = await readFile(fileURLToPath(new URL('../../outputs/fixtures/Day4_Unclear_Scan_Transcription.txt', import.meta.url)));
  await expectStatus(() => saveGoal(userA, '  '), 400);
  await expectStatus(() => saveGoal(userA, 'x'.repeat(161)), 400);
  await expectStatus(() => saveEmail(userA, new File([clear], 'unsupported.pdf', { type: 'application/pdf' })), 400);
  await expectStatus(() => saveEmail(userA, new File([], 'empty.eml', { type: 'message/rfc822' })), 400);
  await expectStatus(() => saveEmail(userA, new File([new Uint8Array(2 * 1024 * 1024 + 1)], 'too-large.eml', { type: 'message/rfc822' })), 400);
  const goalRequestId = randomUUID();
  const goal = await saveGoal(userA, 'Prepare for a job interview', goalRequestId);
  if ((await saveGoal(userA, 'Prepare for a job interview', goalRequestId)).id !== goal.id) throw new Error('Goal retry created a duplicate.');
  await expectStatus(() => saveGoal(userA, 'Different goal using the same request', goalRequestId), 409);
  const otherAccountGoal = await saveGoal(userB, 'Fictional goal for another account', goalRequestId);
  if (otherAccountGoal.id === goal.id) throw new Error('A request ID crossed participant accounts.');
  const sourceRequestId = randomUUID();
  const source = await saveEmail(userA, new File([clear], 'fictional-clear.eml', { type: 'message/rfc822' }), sourceRequestId);
  if ((await saveEmail(userA, new File([clear], 'fictional-clear.eml', { type: 'message/rfc822' }), sourceRequestId)).id !== source.id) throw new Error('Document retry created a duplicate.');
  await expectStatus(() => saveEmail(userA, new File(['changed content'], 'fictional-clear.eml', { type: 'message/rfc822' }), sourceRequestId), 409);
  const storedFiles = await list({ prefix: `${source.participantId}/`, token: process.env.BLOB_READ_WRITE_TOKEN });
  if (storedFiles.hasMore || storedFiles.blobs.length !== 1 || storedFiles.blobs[0].pathname !== source.blobPath) {
    throw new Error('Document retry created an extra private file.');
  }
  blobPaths.push(source.blobPath!);
  const ownText = await emailTextFor(userA, source.id);
  if (!ownText.text.includes('You are required to attend')) throw new Error('Owner could not read source text.');
  await expectStatus(() => emailTextFor(userB, source.id), 404);
  const passage = 'You are required to attend the Job Readiness orientation on December 4, 2026, at 10:00 a.m. at the Sample Community Learning Center, Room 2.';
  await expectStatus(() => selectRequirement(userA, source.id, 'short'), 400);
  await expectStatus(() => selectRequirement(userA, source.id, 'x'.repeat(1501)), 400);
  await expectStatus(() => selectRequirement(userA, source.id, 'Invented obligation absent from the document'), 422);
  const requirementRequestId = randomUUID();
  const requirement = await selectRequirement(userA, source.id, passage, requirementRequestId);
  if ((await selectRequirement(userA, source.id, passage, requirementRequestId)).id !== requirement.id) throw new Error('Passage retry created a duplicate.');
  await expectStatus(() => selectRequirement(userA, source.id, 'Different documented wording with the same request', requirementRequestId), 409);
  if (requirement.status !== 'AWAITING_PARTICIPANT_REVIEW') throw new Error('Clear passage review status was wrong.');
  await expectStatus(() => draftPlan(userA, goal.id, requirement.id), 409);
  await expectStatus(() => confirmRequirement(userB, requirement.id), 404);
  await confirmRequirement(userA, requirement.id);
  if ((await confirmRequirement(userA, requirement.id)).id !== requirement.id) throw new Error('Confirmation retry did not return its saved record.');
  await expectStatus(() => draftPlan(userB, goal.id, requirement.id), 404);
  const draftRequestId = randomUUID();
  const draft = await draftPlan(userA, goal.id, requirement.id, draftRequestId);
  if ((await draftPlan(userA, goal.id, requirement.id, draftRequestId)).id !== draft.id) throw new Error('Draft retry created a duplicate.');
  if (draft.status !== 'DRAFT') throw new Error('Plan became active before approval.');
  await expectStatus(() => approvePlan(userA, draft.id, []), 400);
  await expectStatus(() => approvePlan(userA, draft.id, ['  ']), 400);
  await expectStatus(() => approvePlan(userA, draft.id, ['x'.repeat(501)]), 400);
  await expectStatus(() => approvePlan(userB, draft.id, ['A valid-looking step']), 404);
  const approvalRequestId = randomUUID();
  await approvePlan(userA, draft.id, ['Practice interview answers', `Attend orientation from source: ${passage}`], approvalRequestId);
  if ((await approvePlan(userA, draft.id, ['Practice interview answers', `Attend orientation from source: ${passage}`], approvalRequestId)).id !== draft.id) throw new Error('Approval retry did not return the approved version.');
  await expectStatus(() => approvePlan(userA, draft.id, ['Changed after approval'], approvalRequestId), 409);
  await expectStatus(() => approvePlan(userA, draft.id, ['Approve twice']), 409);
  const reopened = await stateFor(userA);
  const recordCounts = await Promise.all([
    db().goal.count({ where: { participantId: source.participantId } }),
    db().sourceDocument.count({ where: { participantId: source.participantId } }),
    db().requirement.count({ where: { participantId: source.participantId } }),
    db().planVersion.count({ where: { participantId: source.participantId } }),
  ]);
  if (recordCounts.some((count) => count !== 1)) throw new Error(`Retry created duplicate database records: ${recordCounts.join(',')}`);
  if (reopened.goals.filter((item) => item.id === goal.id).length !== 1 ||
      reopened.documents.filter((item) => item.id === source.id).length !== 1 ||
      reopened.requirements.filter((item) => item.id === requirement.id).length !== 1 ||
      reopened.plans.filter((item) => item.id === draft.id).length !== 1) {
    throw new Error('A retry produced duplicate participant records.');
  }
  const approved = reopened.plans.find((plan) => plan.id === draft.id);
  if (approved?.status !== 'APPROVED' ||
      approved.goalId !== goal.id ||
      approved.requirementId !== requirement.id ||
      approved.sourceFilename !== 'fictional-clear.eml' ||
      JSON.stringify((approved.content as { steps?: string[] }).steps) !== JSON.stringify(['Practice interview answers', `Attend orientation from source: ${passage}`])) {
    throw new Error('Approved plan did not reopen as the edited version.');
  }
  const otherState = await stateFor(userB);
  if (otherState.plans.length !== 0 || otherState.goals.length !== 1 || otherState.goals[0].id !== otherAccountGoal.id) {
    throw new Error('Another account could read the plan or goal.');
  }
  const nextGoal = await saveGoal(userA, 'Explore a second fictional job goal');
  const secondDraft = await draftPlan(userA, nextGoal.id, requirement.id);
  await approvePlan(userA, secondDraft.id, ['Review my second fictional goal']);
  const versions = (await stateFor(userA)).plans;
  if (versions.find((plan) => plan.id === draft.id)?.status !== 'NEEDS_REVIEW' ||
      versions.find((plan) => plan.id === secondDraft.id)?.status !== 'APPROVED') {
    throw new Error('Approving a new version did not retire the former active plan.');
  }

  const unclearSource = await saveEmail(userA, new File([unclear], 'fictional-unclear.eml', { type: 'message/rfc822' }));
  blobPaths.push(unclearSource.blobPath!);
  const unclearRequirement = await selectRequirement(userA, unclearSource.id, 'Please attend [number illegible] sessions by December [day illegible], 2026.');
  if (unclearRequirement.status !== 'NEEDS_CLARIFICATION') throw new Error('Unclear fields were not flagged.');
  await expectStatus(() => confirmRequirement(userA, unclearRequirement.id), 409);
  await expectStatus(() => draftPlan(userA, goal.id, unclearRequirement.id), 409);

  await expectStatus(() => saveIntakeAnswer(userA, 'barrier', 'x'), 400);
  await expectStatus(() => saveIntakeAnswer(userA, 'unknown', 'Fictional answer'), 400);
  await expectStatus(() => confirmIntake(userB), 409);
  for (let count = 1; count <= 3; count++) {
    const skipped = await skipIntakeQuestion(userA, 'barrier');
    if (skipped.skipCount !== count || skipped.offerReason !== (count >= 3)) throw new Error('Three-skip transition was wrong.');
  }
  await saveIntakeAnswer(userA, 'strength', 'I can practice with a friend');
  await saveIntakeAnswer(userA, 'barrier', 'Travel takes time');
  await saveIntakeAnswer(userA, 'support', 'A reminder before leaving');
  await confirmIntake(userA);
  const intake = await intakeFor(userA);
  if (!intake.confirmed || intake.nextQuestionKey !== null || intake.skipReasonCollectionAvailable ||
      (await intakeFor(userB)).answers.some((answer) => answer.text)) {
    throw new Error('Intake confirmation, resume, or account isolation failed.');
  }
  const intakeDraft = await draftPlan(userA, goal.id, requirement.id);
  const intakeSteps = (intakeDraft.content as { steps: string[] }).steps;
  if (!intakeSteps.some((step) => step.includes('Travel takes time'))) throw new Error('Confirmed intake did not inform the draft.');
  await approvePlan(userA, intakeDraft.id, intakeSteps);
  await saveIntakeAnswer(userA, 'barrier', 'Bus service is limited');
  const afterEdit = await stateFor(userA);
  const revised = afterEdit.plans.find((plan) => plan.status === 'DRAFT');
  if (afterEdit.plans.find((plan) => plan.id === intakeDraft.id)?.status !== 'NEEDS_REVIEW' ||
      !revised || !(revised.content as { steps: string[] }).steps.some((step) => step.includes('Bus service is limited')) ||
      (await intakeFor(userA)).answers.find((answer) => answer.key === 'support')?.text !== 'A reminder before leaving') {
    throw new Error('Plan-relevant intake edit did not preserve history and prepare a revised draft.');
  }
  await saveIntakeAnswer(userA, 'support', 'A reminder and transit plan');
  await expectStatus(() => approvePlan(userA, revised.id, (revised.content as { steps: string[] }).steps), 409);
  await expectStatus(() => replaceRequirement(userB, requirement.id, null), 404);
  await expectStatus(() => replaceRequirement(userA, requirement.id, 'Invented replacement text absent from source'), 422);
  const changed = await replaceRequirement(userA, requirement.id, 'Please bring the attached enrollment form to the orientation.');
  const replacement = changed.replacement;
  if (!replacement || replacement.status !== 'AWAITING_PARTICIPANT_REVIEW') {
    throw new Error('Corrected extraction did not require participant review.');
  }
  await expectStatus(() => confirmRequirement(userA, requirement.id), 409);
  await expectStatus(() => draftPlan(userA, goal.id, replacement.id), 409);
  await confirmRequirement(userA, replacement.id);
  const correctedDraft = await draftPlan(userA, goal.id, replacement.id);
  await approvePlan(userA, correctedDraft.id, ['Bring the enrollment form from the confirmed notice']);
  await expectStatus(() => trashDocument(userB, source.id), 404);
  await trashDocument(userA, source.id);
  await expectStatus(() => trashDocument(userA, source.id), 409);
  await expectStatus(() => emailTextFor(userA, source.id), 404);
  await expectStatus(() => confirmRequirement(userA, replacement.id), 409);
  await expectStatus(() => draftPlan(userA, goal.id, replacement.id), 409);
  const trashedState = await stateFor(userA);
  if (!trashedState.trashedDocuments.some((item) => item.id === source.id) ||
      trashedState.requirements.find((item) => item.id === replacement.id)?.status !== 'SOURCE_REMOVED' ||
      trashedState.plans.find((item) => item.id === correctedDraft.id)?.status !== 'NEEDS_REVIEW') {
    throw new Error('Trash did not invalidate the source, requirement, and plan together.');
  }
  await expectStatus(() => restoreDocument(userB, source.id), 404);
  await restoreDocument(userA, source.id);
  await expectStatus(() => restoreDocument(userA, source.id), 409);
  if ((await stateFor(userA)).requirements.find((item) => item.id === replacement.id)?.status !== 'AWAITING_PARTICIPANT_REVIEW' ||
      (await stateFor(userA)).plans.find((item) => item.id === correctedDraft.id)?.status !== 'NEEDS_REVIEW') {
    throw new Error('Restore silently reapproved a requirement or plan.');
  }
  await confirmRequirement(userA, replacement.id);
  const restoredDraft = await draftPlan(userA, goal.id, replacement.id);
  await approvePlan(userA, restoredDraft.id, ['Review the restored source before going to orientation']);
  await trashDocument(userA, source.id);
  await db().sourceDocument.update({ where: { id: source.id }, data: { purgeAfter: new Date(Date.now() - 1000) } });
  await expectStatus(() => restoreDocument(userA, source.id), 409);
  if (await purgeExpiredDocuments() !== 1) throw new Error('Expired fictional source was not purged.');
  const purged = await db().sourceDocument.findUnique({ where: { id: source.id } });
  const purgedState = await stateFor(userA);
  if (purged?.state !== 'PURGED' || purged.blobPath || purged.filename ||
      purgedState.documents.some((item) => item.id === source.id) ||
      purgedState.trashedDocuments.some((item) => item.id === source.id) ||
      purgedState.requirements.some((item) => item.sourceDocumentId === source.id && item.statement) ||
      purgedState.plans.some((plan) => JSON.stringify(plan.content).includes(passage))) {
    throw new Error('Purge left source wording or file references in live views.');
  }
  await expectStatus(() => restoreDocument(userA, source.id), 409);
  console.log('PASS: fictional intake save, resume, three skips, confirmation, account isolation, and plan-relevant edit produced a revised draft.');
  console.log('PASS: correction requires source wording and review; Trash invalidates requirement and plan; restore requires new review; expired source purges and cannot restore.');

  console.log('PASS: fictional goal, uploaded source, reviewed requirement, edited approved plan, and exact reopening.');
  console.log('PASS: another account cannot read the source or act on the requirement, goal, or plan.');
  console.log('PASS: absent wording is rejected and simulated unreadable fields cannot be confirmed or planned.');
  console.log('PASS: invalid goals/files/passages/plan steps are rejected; unconfirmed, cross-account, and repeat approvals are blocked; newer approval retires the previous active plan.');
  console.log('PASS: same request IDs replay original goal, document, passage, draft, and approval; changed content with the same ID is rejected.');
} finally {
  for (const testUser of [userA, userB]) {
    const participant = await db().participant.findUnique({ where: { clerkUserId: testUser } });
    if (participant) {
      await db().$transaction([
        db().planRequirement.deleteMany({ where: { planVersion: { participantId: participant.id } } }),
        db().planGoal.deleteMany({ where: { planVersion: { participantId: participant.id } } }),
        db().planVersion.deleteMany({ where: { participantId: participant.id } }),
        db().requirement.deleteMany({ where: { participantId: participant.id } }),
        db().intakeAnswer.deleteMany({ where: { participantId: participant.id } }),
        db().changeEvent.deleteMany({ where: { participantId: participant.id } }),
        db().sourceDocument.deleteMany({ where: { participantId: participant.id } }),
        db().goal.deleteMany({ where: { participantId: participant.id } }),
        db().participant.deleteMany({ where: { id: participant.id } }),
      ]);
    }
  }
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    for (const path of blobPaths) await del(path, { token: process.env.BLOB_READ_WRITE_TOKEN });
  }
}
