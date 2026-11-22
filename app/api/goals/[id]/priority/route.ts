import { NextResponse } from 'next/server';
import { setPriorityGoal } from '../../../../../lib/coordination';
import { requireSameOrigin, responseForError, signedInUserId } from '../../../../../lib/route';

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    requireSameOrigin(request);
    const { id } = await context.params;
    const goal = await setPriorityGoal(await signedInUserId(), id);
    return NextResponse.json({ id: goal.id, isPriority: goal.isPriority });
  } catch (error) { return responseForError(error); }
}
