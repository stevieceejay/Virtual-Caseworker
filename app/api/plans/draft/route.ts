import { NextResponse } from 'next/server';
import { draftPlan } from '../../../../lib/journey';
import { requireRequestId } from '../../../../lib/request-id';
import { requireSameOrigin, responseForError, signedInUserId } from '../../../../lib/route';

export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const userId = await signedInUserId();
    const body = await request.json();
    const plan = await draftPlan(userId, body.goalIds ?? body.goalId, body.requirementIds ?? body.requirementId, requireRequestId(request.headers.get('idempotency-key')));
    return NextResponse.json({ id: plan.id, version: plan.version, status: plan.status, content: plan.content }, { status: 201 });
  } catch (error) {
    return responseForError(error);
  }
}
