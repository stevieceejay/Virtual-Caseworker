import { NextResponse } from 'next/server';
import { saveDocument } from '../../../lib/journey';
import { requireRequestId } from '../../../lib/request-id';
import { JourneyError, requireSameOrigin, responseForError, signedInUserId } from '../../../lib/route';

export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const userId = await signedInUserId();
    const data = await request.formData();
    const file = data.get('file');
    if (!(file instanceof File)) throw new JourneyError('Choose a document file.', 400);
    const document = await saveDocument(userId, file, requireRequestId(request.headers.get('idempotency-key')));
    return NextResponse.json({ id: document.id, filename: document.filename }, { status: 201 });
  } catch (error) {
    return responseForError(error);
  }
}
