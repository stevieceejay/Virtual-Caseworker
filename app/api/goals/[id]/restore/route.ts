import { NextResponse } from 'next/server';
import { restoreGoal } from '../../../../../lib/goal-trash';
import { requireSameOrigin, responseForError, signedInUserId } from '../../../../../lib/route';

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    requireSameOrigin(request);
    const { id } = await context.params;
    return NextResponse.json(await restoreGoal(await signedInUserId(), id));
  } catch (error) { return responseForError(error); }
}
