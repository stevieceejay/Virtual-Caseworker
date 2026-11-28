import { NextResponse } from 'next/server';
import { emailTextFor } from '../../../../../lib/journey';
import { responseForError, signedInUserId } from '../../../../../lib/route';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const userId = await signedInUserId();
    return NextResponse.json(await emailTextFor(userId, (await params).id), {
      headers: { 'Cache-Control': 'private, no-store' },
    });
  } catch (error) {
    return responseForError(error, 'Document could not be opened. Please try again.');
  }
}
