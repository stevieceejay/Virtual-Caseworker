import { NextResponse } from 'next/server';
import { grantReadingReviewAccess, revokeReadingReviewAccess } from '../../../../../lib/human-reading-review';
import { requireSameOrigin, responseForError, signedInUserId } from '../../../../../lib/route';

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    requireSameOrigin(request);
    return NextResponse.json(await grantReadingReviewAccess(await signedInUserId(), (await params).id),
      { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) { return responseForError(error, 'Review access could not be saved.'); }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    requireSameOrigin(request);
    return NextResponse.json(await revokeReadingReviewAccess(await signedInUserId(), (await params).id),
      { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) { return responseForError(error, 'Review access could not be removed.'); }
}
