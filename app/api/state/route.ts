import { NextResponse } from 'next/server';
import { stateFor } from '../../../lib/journey';
import { responseForError, signedInUserId } from '../../../lib/route';

export async function GET() {
  let stage = 'authentication';
  try {
    const userId = await signedInUserId();
    stage = 'state_load';
    return NextResponse.json(await stateFor(userId), {
      headers: { 'Cache-Control': 'private, no-store' },
    });
  } catch (error) {
    return responseForError(error, 'Saved records could not be loaded. Please try again.', { route: '/api/state', stage });
  }
}
