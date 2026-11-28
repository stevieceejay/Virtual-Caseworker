import { get, list, put } from '@vercel/blob';
import { randomUUID } from 'node:crypto';
import { db } from './db.ts';
import { JourneyError } from './error.ts';

export type JournalEntry = {
  eventId: string;
  participantId: string;
  kind: 'goal' | 'source';
  entityId: string;
  action: 'trashed' | 'restored' | 'purged' | 'pending';
  intendedAction?: 'trashed' | 'restored' | 'purged';
  occurredAt: string;
  expiresAt: string;
  purgeAfter: string | null;
};

const day = 86400000;
const prefixRoot = 'vc-deletion-journal';

function settings() {
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  const namespace = process.env.VC_JOURNAL_NAMESPACE;
  if (!token || !namespace || !/^[a-z0-9-]{4,64}$/.test(namespace)) {
    throw new Error('Independent deletion journal is not configured.');
  }
  return { token, prefix: `${prefixRoot}/${namespace}/` };
}

function validEntry(value: unknown): value is JournalEntry {
  if (!value || typeof value !== 'object') return false;
  const item = value as Partial<JournalEntry>;
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  return uuid.test(item.eventId ?? '') && uuid.test(item.participantId ?? '') &&
    uuid.test(item.entityId ?? '') && (item.kind === 'goal' || item.kind === 'source') &&
    ['trashed', 'restored', 'purged', 'pending'].includes(item.action ?? '') &&
    (item.action !== 'pending' || ['trashed', 'restored', 'purged'].includes(item.intendedAction ?? '')) &&
    Number.isFinite(Date.parse(item.occurredAt ?? '')) && Number.isFinite(Date.parse(item.expiresAt ?? '')) &&
    (item.purgeAfter === null || Number.isFinite(Date.parse(item.purgeAfter ?? '')));
}

export function currentJournalEntries(entries: JournalEntry[]): JournalEntry[] {
  const latest = new Map<string, JournalEntry>();
  for (const entry of entries) {
    if (!validEntry(entry)) throw new Error('Deletion journal contains an invalid entry.');
    if (entry.action === 'pending') throw new Error(`Deletion journal has an unresolved write-ahead marker: ${entry.eventId}.`);
    const key = `${entry.kind}:${entry.entityId}`;
    const previous = latest.get(key);
    if (!previous || entry.occurredAt > previous.occurredAt) latest.set(key, entry);
    else if (entry.occurredAt === previous.occurredAt && entry.action !== previous.action) {
      throw new Error(`Deletion journal order is ambiguous for ${key}.`);
    }
  }
  return [...latest.values()];
}

export async function prepareDeletionJournal(participantId: string, kind: JournalEntry['kind'],
  entityId: string, action: 'trashed' | 'restored' | 'purged'): Promise<string | undefined> {
  if (process.env.VC_JOURNAL_ENABLED !== 'true') return undefined;
  const { token, prefix } = settings();
  const now = new Date();
  const eventId = randomUUID();
  const ttlDays = action === 'trashed' ? 120 : 90;
  const entry: JournalEntry = { eventId, participantId, kind, entityId, action: 'pending',
    intendedAction: action, occurredAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + ttlDays * day).toISOString(), purgeAfter: null };
  if (!validEntry(entry)) throw new Error('Cannot prepare an invalid deletion journal marker.');
  await put(`${prefix}${eventId}.json`, JSON.stringify(entry), { access: 'private', token,
    contentType: 'application/json', addRandomSuffix: false, allowOverwrite: false, ttlDays });
  return eventId;
}

export async function prepareUserDeletion(userId: string, kind: JournalEntry['kind'], entityId: string,
  action: 'trashed' | 'restored', replacementPriorityId: unknown = null): Promise<string | undefined> {
  if (process.env.VC_JOURNAL_ENABLED !== 'true') return undefined;
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuid.test(entityId)) throw new JourneyError('Choose a valid record.', 400);
  const record = kind === 'goal'
    ? await db().goal.findFirst({ where: { id: entityId, participant: { clerkUserId: userId } },
      select: { participantId: true, state: true, isPriority: true, purgeAfter: true } })
    : await db().sourceDocument.findFirst({ where: { id: entityId, participant: { clerkUserId: userId } },
      select: { participantId: true, state: true, purgeAfter: true } });
  if (!record) throw new JourneyError('Record not found.', 404);
  if (record.state !== (action === 'trashed' ? 'ACTIVE' : 'TRASH')) {
    throw new JourneyError('This record changed. Reload before trying again.', 409);
  }
  if (action === 'restored' && (!record.purgeAfter || record.purgeAfter <= new Date())) {
    throw new JourneyError('This record is no longer restorable.', 409);
  }
  if (kind === 'goal' && action === 'trashed' && replacementPriorityId !== null) {
    if (typeof replacementPriorityId !== 'string' || !uuid.test(replacementPriorityId) ||
        replacementPriorityId === entityId || !('isPriority' in record) || !record.isPriority) {
      throw new JourneyError('Choose a valid replacement priority.', 400);
    }
    const replacement = await db().goal.findFirst({ where: { id: replacementPriorityId,
      participantId: record.participantId, state: 'ACTIVE' }, select: { id: true } });
    if (!replacement) throw new JourneyError('Replacement priority not found.', 404);
  }
  return prepareDeletionJournal(record.participantId, kind, entityId, action);
}

export async function publishDeletionJournal(eventId?: string) {
  const { token, prefix } = settings();
  const now = new Date();
  const target = eventId ? await db().changeEvent.findUnique({ where: { id: eventId },
    select: { participantId: true, entityKind: true, entityId: true } }) : null;
  if (eventId && !target) throw new Error('The committed deletion event is missing.');
  const events = await db().changeEvent.findMany({ where: {
    ...(target ? { participantId: target.participantId, entityKind: target.entityKind,
      entityId: target.entityId } : {}),
    entityKind: { in: ['goal', 'source'] }, action: { in: ['trashed', 'restored', 'purged'] }, expiresAt: { gt: now },
  }, orderBy: { occurredAt: 'asc' } });
  let published = 0;
  for (const event of events) {
    const kind = event.entityKind as JournalEntry['kind'];
    const action = event.action as JournalEntry['action'];
    const record = kind === 'goal'
      ? await db().goal.findUnique({ where: { id: event.entityId }, select: { purgeAfter: true, state: true } })
      : await db().sourceDocument.findUnique({ where: { id: event.entityId }, select: { purgeAfter: true, state: true } });
    if (!record) throw new Error(`Cannot journal missing ${kind}:${event.entityId}.`);
    const purgeAfter = action === 'trashed' && record.state === 'TRASH' ? record.purgeAfter?.toISOString() ?? null : null;
    if (action === 'trashed' && record.state === 'TRASH' && !purgeAfter) throw new Error('Trash deadline is missing.');
    const entry: JournalEntry = { eventId: event.id, participantId: event.participantId, kind,
      entityId: event.entityId, action, occurredAt: event.occurredAt.toISOString(),
      expiresAt: event.expiresAt.toISOString(), purgeAfter };
    const remaining = Math.floor((event.expiresAt.getTime() - now.getTime()) / day);
    if (remaining < 1) continue;
    await put(`${prefix}${event.id}.json`, JSON.stringify(entry), {
      access: 'private', token, contentType: 'application/json', addRandomSuffix: false,
      allowOverwrite: true, ttlDays: Math.min(remaining, 120),
    });
    published++;
  }
  return published;
}

export async function syncDeletionAfterSave(eventId?: string) {
  if (process.env.VC_JOURNAL_ENABLED !== 'true') return;
  try {
    const published = await publishDeletionJournal(eventId);
    if (eventId && published < 1) throw new Error('The committed deletion event was not published.');
  }
  catch (error) {
    console.error('Independent deletion journal sync failed:', error);
    throw new JourneyError('The change saved, but its recovery record is pending. Reload before another action.', 503);
  }
}

export async function readDeletionJournal(): Promise<JournalEntry[]> {
  const { token, prefix } = settings();
  const entries: JournalEntry[] = [];
  let cursor: string | undefined;
  do {
    const page = await list({ prefix, cursor, limit: 1000, token });
    for (const blob of page.blobs) {
      const response = await get(blob.pathname, { access: 'private', token, useCache: false });
      if (!response) throw new Error(`Journal item is missing: ${blob.pathname}.`);
      const entry = JSON.parse(await new Response(response.stream).text()) as unknown;
      if (!validEntry(entry)) throw new Error(`Journal item is invalid: ${blob.pathname}.`);
      entries.push(entry);
    }
    cursor = page.cursor;
  } while (cursor);
  return entries;
}
