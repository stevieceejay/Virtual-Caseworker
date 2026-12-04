import { NextResponse } from 'next/server';
import { saveGoal } from '../../../lib/journey';
import { requireRequestId } from '../../../lib/request-id';
import { requireSameOrigin, responseForError, signedInUserId } from '../../../lib/route';

export async function POST(request: Request) {
  let stage = 'origin';
  try {
    requireSameOrigin(request);
    stage = 'authentication';
    const userId = await signedInUserId();
    stage = 'request_parse';
    const body = await request.json();
    stage = 'goal_save';
    const goal = await saveGoal(userId, body.title, requireRequestId(request.headers.get('idempotency-key')));
    return NextResponse.json({ id: goal.id, title: goal.title }, { status: 201 });
  } catch (error) {
    return responseForError(error, undefined, { route: '/api/goals', stage });
  }
}
