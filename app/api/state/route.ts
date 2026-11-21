import { NextResponse } from 'next/server';
import { stateFor } from '../../../lib/journey';
import { responseForError, signedInUserId } from '../../../lib/route';

export async function GET() {
  try {
    return NextResponse.json(await stateFor(await signedInUserId()));
  } catch (error) {
    return responseForError(error, 'Saved records could not be loaded. Please try again.');
  }
}
