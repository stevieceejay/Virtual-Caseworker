import { NextResponse } from 'next/server';
import { restoreGoal } from '../../../../../lib/goal-trash';
import { prepareUserDeletion, syncDeletionAfterSave } from '../../../../../lib/deletion-journal';
import { requireSameOrigin, responseForError, signedInUserId } from '../../../../../lib/route';

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    requireSameOrigin(request);
    const { id } = await context.params;
    const userId = await signedInUserId();
    const journalEventId = await prepareUserDeletion(userId, 'goal', id, 'restored');
    const result = await restoreGoal(userId, id, journalEventId);
    await syncDeletionAfterSave(journalEventId);
    return NextResponse.json(result);
  } catch (error) { return responseForError(error); }
}
