import { NextResponse } from 'next/server';
import { approvePlan } from '../../../../../lib/journey';
import { requireRequestId } from '../../../../../lib/request-id';
import { requireSameOrigin, responseForError, signedInUserId } from '../../../../../lib/route';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    requireSameOrigin(request);
    const userId = await signedInUserId();
    const body = await request.json();
    const plan = await approvePlan(userId, (await params).id, body.steps, requireRequestId(request.headers.get('idempotency-key')));
    return NextResponse.json({ id: plan.id, version: plan.version, status: plan.status, content: plan.content });
  } catch (error) {
    return responseForError(error);
  }
}
