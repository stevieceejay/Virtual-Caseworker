import { timingSafeEqual } from 'node:crypto';
import { runRetention } from '../../../../lib/retention.ts';

export const runtime = 'nodejs';

function authorized(request: Request, secret: string) {
  const received = request.headers.get('authorization') ?? '';
  const expected = `Bearer ${secret}`;
  const actualBytes = Buffer.from(received);
  const expectedBytes = Buffer.from(expected);
  return actualBytes.length === expectedBytes.length && timingSafeEqual(actualBytes, expectedBytes);
}

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (process.env.VC_CLEANUP_ENABLED !== 'true' || !secret) {
    return Response.json({ error: 'Retention is not enabled.' }, { status: 503 });
  }
  if (!authorized(request, secret)) {
    return Response.json({ error: 'Unauthorized.' }, { status: 401 });
  }
  try {
    return Response.json(await runRetention());
  } catch (error) {
    console.error('Retention failed:', error);
    return Response.json({ error: 'Retention failed; retry is required.' }, { status: 500 });
  }
}
