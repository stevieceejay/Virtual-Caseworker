import { NextResponse } from 'next/server';
import { replaceRequirement } from '../../../../../lib/transitions';
import { requireSameOrigin, responseForError, signedInUserId } from '../../../../../lib/route';

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    requireSameOrigin(request);
    const body = await request.json();
    const result = await replaceRequirement(await signedInUserId(), (await params).id, body.passage ?? null);
    return NextResponse.json(result);
  } catch (error) {
    return responseForError(error);
  }
}
