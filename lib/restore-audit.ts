export type DeletionRecord = {
  kind: 'goal' | 'source';
  id: string;
  participantId: string;
  state: 'TRASH' | 'PURGED';
  purgeAfter: string | null;
};

export type RestoredRecord = {
  kind: 'goal' | 'source';
  id: string;
  participantId: string;
  state: string;
  title?: string | null;
  pathType?: string | null;
  pathAnswerCount?: number;
  filename?: string | null;
  blobPath?: string | null;
  isPriority?: boolean;
  purgeAfter?: Date | null;
  linkedTextCount: number;
  approvedPlanCount: number;
};

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function validateDeletionManifest(input: unknown): DeletionRecord[] {
  if (!input || typeof input !== 'object' || !Array.isArray((input as { deletions?: unknown }).deletions)) {
    throw new Error('A deletion manifest with a deletions list is required.');
  }
  const records = (input as { deletions: unknown[] }).deletions;
  const seen = new Set<string>();
  for (const item of records) {
    if (!item || typeof item !== 'object') throw new Error('Invalid deletion record.');
    const row = item as Partial<DeletionRecord>;
    if (!['goal', 'source'].includes(row.kind ?? '') || !uuid.test(row.id ?? '') ||
        !uuid.test(row.participantId ?? '') || !['TRASH', 'PURGED'].includes(row.state ?? '') ||
        (row.state === 'TRASH' && (!row.purgeAfter || !Number.isFinite(Date.parse(row.purgeAfter)))) ||
        (row.state === 'PURGED' && row.purgeAfter !== null)) {
      throw new Error('Invalid deletion record.');
    }
    const key = `${row.kind}:${row.id}`;
    if (seen.has(key)) throw new Error('Duplicate deletion record.');
    seen.add(key);
  }
  return records as DeletionRecord[];
}

export function auditRestoredDeletion(expected: DeletionRecord, actual: RestoredRecord | null): string[] {
  const problems: string[] = [];
  if (!actual) return [`${expected.kind}:${expected.id} is missing from the restored database; review referential integrity manually.`];
  if (actual.participantId !== expected.participantId || actual.kind !== expected.kind || actual.id !== expected.id) {
    problems.push(`${expected.kind}:${expected.id} ownership or identity changed.`);
  }
  if (actual.state !== expected.state) problems.push(`${expected.kind}:${expected.id} reverted to ${actual.state}.`);
  if (expected.state === 'TRASH') {
    if (!actual.purgeAfter || actual.purgeAfter.getTime() !== Date.parse(expected.purgeAfter!)) {
      problems.push(`${expected.kind}:${expected.id} Trash deadline changed.`);
    }
    if (actual.isPriority) problems.push(`${expected.kind}:${expected.id} became a priority again.`);
  } else if (actual.title || actual.pathType || actual.pathAnswerCount || actual.filename || actual.blobPath || actual.linkedTextCount) {
    problems.push(`${expected.kind}:${expected.id} has content or a file reference after purge.`);
  }
  if (actual.approvedPlanCount) problems.push(`${expected.kind}:${expected.id} has an approved dependent plan.`);
  return problems;
}
