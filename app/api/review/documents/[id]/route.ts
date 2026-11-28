import { NextResponse } from 'next/server';
import { decideReadingReview, readingReviewDetails } from '../../../../../lib/human-reading-review';
import { JourneyError, requireSameOrigin, responseForError, signedInUserId } from '../../../../../lib/route';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    return NextResponse.json(await readingReviewDetails(await signedInUserId(), (await params).id),
      { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) { return responseForError(error, 'The document reading could not be opened.'); }
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    requireSameOrigin(request);
    const reviewerId = await signedInUserId();
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new JourneyError('Choose a review decision.', 400);
    return NextResponse.json(await decideReadingReview(reviewerId, (await params).id, body.decision, body.text, body.reason),
      { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) { return responseForError(error, 'The document reading could not be reviewed.'); }
}
