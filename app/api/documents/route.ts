import { NextResponse } from 'next/server';
import { saveDocument } from '../../../lib/journey';
import { requireRequestId } from '../../../lib/request-id';
import { JourneyError, requireSameOrigin, responseForError, signedInUserId } from '../../../lib/route';

export async function POST(request: Request) {
  let stage = 'origin';
  try {
    requireSameOrigin(request);
    stage = 'authentication';
    const userId = await signedInUserId();
    stage = 'multipart';
    const data = await request.formData();
    stage = 'file_selection';
    const file = data.get('file');
    if (!(file instanceof File)) throw new JourneyError('Choose a document file.', 400);
    stage = 'document_save';
    const document = await saveDocument(userId, file, requireRequestId(request.headers.get('idempotency-key')),
      (nextStage) => { stage = nextStage; });
    return NextResponse.json({ id: document.id, filename: document.filename }, { status: 201 });
  } catch (error) {
    return responseForError(error, undefined, { route: '/api/documents', stage });
  }
}
