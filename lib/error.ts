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

const diagnosticTypes = new Set([
  'AggregateError', 'Error', 'ErrorEvent', 'PrismaClientInitializationError',
  'PrismaClientKnownRequestError', 'PrismaClientRustPanicError',
  'PrismaClientUnknownRequestError', 'TypeError',
]);

export function safeErrorDiagnostic(error: unknown) {
  const rawType = error instanceof Error || (typeof error === 'object' && error !== null)
    ? error.constructor?.name : undefined;
  const type = rawType && diagnosticTypes.has(rawType) ? rawType : 'Unknown';
  const rawCode = typeof error === 'object' && error !== null && 'code' in error ? error.code : undefined;
  const code = typeof rawCode === 'string' && /^(?:P\d{4}|E(?:ACCES|CONNREFUSED|CONNRESET|HOSTUNREACH|TIMEDOUT)|ENOTFOUND)$/.test(rawCode)
    ? rawCode : null;
  return { type, code };
}

export function safeFailureRecord(error: unknown, reference: string, context?: { route: string; stage: string }) {
  return { reference, route: context?.route ?? 'unknown', stage: context?.stage ?? 'unknown',
    ...safeErrorDiagnostic(error) };
}
