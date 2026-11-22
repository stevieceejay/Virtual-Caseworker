import { NextResponse } from 'next/server';
import { saveSharedProgress } from '../../../../lib/coordination';
import { requireRequestId } from '../../../../lib/request-id';
import { requireSameOrigin, responseForError, signedInUserId } from '../../../../lib/route';

export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const input = await request.json();
    const entry = await saveSharedProgress(await signedInUserId(), input, requireRequestId(request.headers.get('idempotency-key')));
    return NextResponse.json({ id: entry.id }, { status: 201 });
  } catch (error) { return responseForError(error); }
}
