import { NextResponse } from 'next/server';
import { restoreDocument } from '../../../../../lib/transitions';
import { requireSameOrigin, responseForError, signedInUserId } from '../../../../../lib/route';

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    requireSameOrigin(request);
    const restored = await restoreDocument(await signedInUserId(), (await params).id);
    return NextResponse.json({ id: restored.id, state: restored.state });
  } catch (error) {
    return responseForError(error);
  }
}
