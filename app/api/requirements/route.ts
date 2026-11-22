import { NextResponse } from 'next/server';
import { selectRequirement } from '../../../lib/journey';
import { requireRequestId } from '../../../lib/request-id';
import { requireSameOrigin, responseForError, signedInUserId } from '../../../lib/route';

export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const userId = await signedInUserId();
    const body = await request.json();
    const requirement = await selectRequirement(userId, body.sourceId, body.passage, requireRequestId(request.headers.get('idempotency-key')), body.claimKind ?? 'REQUIREMENT');
    return NextResponse.json({
      id: requirement.id, sourceDocumentId: requirement.sourceDocumentId,
      statement: requirement.statement, status: requirement.status, claimKind: requirement.claimKind,
    }, { status: 201 });
  } catch (error) {
    return responseForError(error);
  }
}
