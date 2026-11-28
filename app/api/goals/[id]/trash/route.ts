import { NextResponse } from 'next/server';
import { trashGoal } from '../../../../../lib/goal-trash';
import { prepareUserDeletion, syncDeletionAfterSave } from '../../../../../lib/deletion-journal';
import { requireSameOrigin, responseForError, signedInUserId } from '../../../../../lib/route';

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    requireSameOrigin(request);
    const { id } = await context.params;
    const body = await request.json();
    const userId = await signedInUserId();
    const journalEventId = await prepareUserDeletion(userId, 'goal', id, 'trashed', body.replacementPriorityId ?? null);
    const result = await trashGoal(userId, id, body.replacementPriorityId ?? null, journalEventId);
    await syncDeletionAfterSave(journalEventId);
    return NextResponse.json(result);
  } catch (error) { return responseForError(error); }
}
