import { NextResponse } from 'next/server';
import { saveDirectoryCheck } from '../../../../../../lib/directory-check';
import { JourneyError, requireSameOrigin, responseForError, signedInUserId } from '../../../../../../lib/route';

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    requireSameOrigin(request);
    const reviewerId = await signedInUserId();
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new JourneyError('Complete the source-check worksheet.', 400);
    return NextResponse.json(await saveDirectoryCheck(reviewerId, (await params).id, body),
      { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) { return responseForError(error, 'The directory check could not be saved.'); }
}
