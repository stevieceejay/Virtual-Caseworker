import { auth } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import { errorDetails, JourneyError } from './error';
export { requireSameOrigin } from './origin';

export { JourneyError };

export async function signedInUserId(): Promise<string> {
  const { userId } = await auth();
  if (!userId) throw new JourneyError('Please sign in to continue.', 401);
  const expectedHost = process.env.VC_FICTIONAL_DB_HOST;
  const databaseUrl = process.env.DATABASE_URL;
  if (!expectedHost || !databaseUrl || new URL(databaseUrl).hostname !== expectedHost) {
    throw new JourneyError('The fictional-data demo storage is not available.', 503);
  }
  return userId;
}

export function responseForError(error: unknown, fallback = 'This could not be saved. Please try again.'): NextResponse {
  const { status, message } = errorDetails(error, fallback);
  return NextResponse.json({ error: message }, { status });
}
