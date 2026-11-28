import { NextResponse } from 'next/server';
import { reviewDocumentCopy } from '../../../../../../lib/human-reading-review';
import { responseForError, signedInUserId } from '../../../../../../lib/route';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { source, raw } = await reviewDocumentCopy(await signedInUserId(), (await params).id);
    const safeName = (source.filename || 'document').replace(/[\r\n"\\]/g, '_');
    return new NextResponse(new Uint8Array(raw), { headers: {
      'Content-Type': source.mimeType || 'application/octet-stream',
      'Content-Disposition': `attachment; filename="${safeName}"`,
      'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
    } });
  } catch (error) { return responseForError(error, 'The original document could not be opened.'); }
}
