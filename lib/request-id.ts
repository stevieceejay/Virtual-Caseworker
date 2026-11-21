import { JourneyError } from './error.ts';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function requireRequestId(value: unknown): string {
  if (typeof value !== 'string' || !uuid.test(value)) {
    throw new JourneyError('Save request ID is missing or invalid. Please retry from the app.', 400);
  }
  return value.toLowerCase();
}

export function requireMatchingRetry(matches: boolean): void {
  if (!matches) throw new JourneyError('This save request was already used for different information. Please start a new save.', 409);
}

export function isUniqueConflict(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
}

export async function createOrReplay<T>(options: {
  findExisting: () => Promise<T | null>;
  matches: (existing: T) => boolean;
  create: () => Promise<T>;
}): Promise<T> {
  const replay = (existing: T) => {
    requireMatchingRetry(options.matches(existing));
    return existing;
  };
  const existing = await options.findExisting();
  if (existing) return replay(existing);
  try {
    return await options.create();
  } catch (error) {
    if (isUniqueConflict(error)) {
      const afterConflict = await options.findExisting();
      if (afterConflict) return replay(afterConflict);
    }
    throw error;
  }
}
