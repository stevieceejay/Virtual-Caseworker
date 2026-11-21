import { NextResponse } from 'next/server';
import { saveGoal } from '../../../lib/journey';
import { requireRequestId } from '../../../lib/request-id';
import { requireSameOrigin, responseForError, signedInUserId } from '../../../lib/route';

export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const userId = await signedInUserId();
    const body = await request.json();
    const goal = await saveGoal(userId, body.title, requireRequestId(request.headers.get('idempotency-key')));
    return NextResponse.json({ id: goal.id, title: goal.title }, { status: 201 });
  } catch (error) {
    return responseForError(error);
  }
}
