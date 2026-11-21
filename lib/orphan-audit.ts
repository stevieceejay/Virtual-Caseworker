type ListedBlob = { pathname: string; uploadedAt: Date | string };
type BlobPage = { blobs: ListedBlob[]; cursor?: string; hasMore: boolean };

const documentPath = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.eml$/i;

export async function auditOrphanDocuments(options: {
  listPage: (cursor?: string) => Promise<BlobPage>;
  referencedPaths: (paths: string[]) => Promise<Set<string>>;
  now: Date;
  minimumAgeMs: number;
}) {
  const candidates: string[] = [];
  let scanned = 0;
  let eligible = 0;
  let cursor: string | undefined;
  const seenCursors = new Set<string>();

  while (true) {
    const page = await options.listPage(cursor);
    scanned += page.blobs.length;
    const oldDocumentPaths = page.blobs.filter((blob) => {
      if (!documentPath.test(blob.pathname)) return false;
      const age = options.now.getTime() - new Date(blob.uploadedAt).getTime();
      return Number.isFinite(age) && age >= options.minimumAgeMs;
    }).map((blob) => blob.pathname);
    eligible += oldDocumentPaths.length;
    if (oldDocumentPaths.length) {
      const referenced = await options.referencedPaths(oldDocumentPaths);
      candidates.push(...oldDocumentPaths.filter((path) => !referenced.has(path)));
    }
    if (!page.hasMore) break;
    if (!page.cursor || seenCursors.has(page.cursor)) throw new Error('Blob listing did not advance safely.');
    seenCursors.add(page.cursor);
    cursor = page.cursor;
  }

  return { scanned, eligible, candidates };
}
