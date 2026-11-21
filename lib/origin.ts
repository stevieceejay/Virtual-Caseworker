import { JourneyError } from './error.ts';

export function requireSameOrigin(request: Request): void {
  const origin = request.headers.get('origin');
  if (!origin) return;
  let matches = false;
  try {
    matches = new URL(origin).host === new URL(request.url).host;
  } catch {
    matches = false;
  }
  if (!matches) {
    throw new JourneyError('Request origin is not allowed.', 403);
  }
}
