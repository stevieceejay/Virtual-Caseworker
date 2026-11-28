import { NextResponse } from 'next/server';
import { restoreDocument } from '../../../../../lib/transitions';
import { prepareUserDeletion, syncDeletionAfterSave } from '../../../../../lib/deletion-journal';
import { requireSameOrigin, responseForError, signedInUserId } from '../../../../../lib/route';

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    requireSameOrigin(request);
    const userId = await signedInUserId();
    const id = (await params).id;
    const journalEventId = await prepareUserDeletion(userId, 'source', id, 'restored');
    const restored = await restoreDocument(userId, id, journalEventId);
    await syncDeletionAfterSave(journalEventId);
    return NextResponse.json({ id: restored.id, state: restored.state });
  } catch (error) {
    return responseForError(error);
  }
}
