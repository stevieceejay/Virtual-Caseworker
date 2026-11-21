export class JourneyError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export function errorDetails(error: unknown, fallback = 'This could not be saved. Please try again.') {
  return error instanceof JourneyError
    ? { status: error.status, message: error.message }
    : { status: 500, message: fallback };
}
