import { NextResponse } from 'next/server';
import { trashDocument } from '../../../../../lib/transitions';
import { requireSameOrigin, responseForError, signedInUserId } from '../../../../../lib/route';

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    requireSameOrigin(request);
    const moved = await trashDocument(await signedInUserId(), (await params).id);
    return NextResponse.json({ id: moved.id, state: moved.state, purgeAfter: moved.purgeAfter });
  } catch (error) {
    return responseForError(error);
  }
}
