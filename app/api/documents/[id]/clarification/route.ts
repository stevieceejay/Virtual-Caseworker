import { NextResponse } from 'next/server';
import { flagSourceForClarification } from '../../../../../lib/transitions';
import { JourneyError, requireSameOrigin, responseForError, signedInUserId } from '../../../../../lib/route';

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    requireSameOrigin(request);
    const userId = await signedInUserId();
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new JourneyError('Describe the issue or submit an empty note.', 400);
    const source = await flagSourceForClarification(userId, (await params).id, body.note);
    return NextResponse.json({
      id: source.id,
      clarificationRequestedAt: source.clarificationRequestedAt,
      clarificationNote: source.clarificationNote,
    }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    return responseForError(error, 'The document could not be flagged for clarification. Please try again.');
  }
}
