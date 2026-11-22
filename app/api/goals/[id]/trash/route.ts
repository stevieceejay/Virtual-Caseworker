import { NextResponse } from 'next/server';
import { trashGoal } from '../../../../../lib/goal-trash';
import { requireSameOrigin, responseForError, signedInUserId } from '../../../../../lib/route';

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    requireSameOrigin(request);
    const { id } = await context.params;
    const body = await request.json();
    return NextResponse.json(await trashGoal(await signedInUserId(), id, body.replacementPriorityId ?? null));
  } catch (error) { return responseForError(error); }
}
