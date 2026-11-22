import { NextResponse } from 'next/server';
import { linkGoalRequirement } from '../../../../../lib/coordination';
import { requireSameOrigin, responseForError, signedInUserId } from '../../../../../lib/route';

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    requireSameOrigin(request);
    const { id } = await context.params;
    const body = await request.json();
    const link = await linkGoalRequirement(await signedInUserId(), id, body.requirementId);
    return NextResponse.json(link, { status: 201 });
  } catch (error) { return responseForError(error); }
}
