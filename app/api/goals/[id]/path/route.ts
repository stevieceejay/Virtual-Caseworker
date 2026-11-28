import { NextResponse } from 'next/server';
import { saveGoalPath } from '../../../../../lib/goal-path';
import { requireSameOrigin, responseForError, signedInUserId } from '../../../../../lib/route';

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    requireSameOrigin(request);
    const { id } = await context.params;
    const saved = await saveGoalPath(await signedInUserId(), id, await request.json().catch(() => null));
    return NextResponse.json({ id: saved.id, pathType: saved.pathType, pathAnswers: saved.pathAnswers });
  } catch (error) {
    return responseForError(error);
  }
}
