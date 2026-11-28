import { NextResponse } from 'next/server';
import { originalDocumentFor } from '../../../../../lib/journey';
import { responseForError, signedInUserId } from '../../../../../lib/route';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { raw, mimeType, filename } = await originalDocumentFor(await signedInUserId(), (await params).id);
    const safeName = (filename || 'document').replace(/[\r\n"\\]/g, '_');
    return new NextResponse(new Uint8Array(raw), {
      headers: {
        'Content-Type': mimeType || 'application/octet-stream',
        'Content-Disposition': `attachment; filename="${safeName}"`,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    return responseForError(error, 'Document could not be opened. Please try again.');
  }
}
