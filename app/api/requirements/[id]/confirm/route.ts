import { NextResponse } from 'next/server';
import { confirmRequirement } from '../../../../../lib/journey';
import { requireSameOrigin, responseForError, signedInUserId } from '../../../../../lib/route';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    requireSameOrigin(request);
    const userId = await signedInUserId();
    const requirement = await confirmRequirement(userId, (await params).id);
    return NextResponse.json({ id: requirement.id, status: requirement.status });
  } catch (error) {
    return responseForError(error);
  }
}
