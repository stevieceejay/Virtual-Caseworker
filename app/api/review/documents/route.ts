import { NextResponse } from 'next/server';
import { readingReviewQueue } from '../../../../lib/human-reading-review';
import { responseForError, signedInUserId } from '../../../../lib/route';

export async function GET() {
  try {
    return NextResponse.json(await readingReviewQueue(await signedInUserId()),
      { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) { return responseForError(error, 'The review queue could not be opened.'); }
}
