import { tmpdir } from 'node:os';
import { JourneyError } from './error.ts';

export type DocumentKind = 'email' | 'pdf' | 'docx' | 'png' | 'jpeg';

const formats: Record<DocumentKind, { extensions: string[]; mimeType: string; maxBytes: number }> = {
  email: { extensions: ['.eml'], mimeType: 'message/rfc822', maxBytes: 2 * 1024 * 1024 },
  pdf: { extensions: ['.pdf'], mimeType: 'application/pdf', maxBytes: 5 * 1024 * 1024 },
  docx: { extensions: ['.docx'], mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', maxBytes: 5 * 1024 * 1024 },
  png: { extensions: ['.png'], mimeType: 'image/png', maxBytes: 4 * 1024 * 1024 },
  jpeg: { extensions: ['.jpg', '.jpeg'], mimeType: 'image/jpeg', maxBytes: 4 * 1024 * 1024 },
};

function hasUnclearPlaceholder(text: string) {
  return /\[[^\]\r\n]{0,80}\b(?:illegible|unclear|missing|unknown|unreadable)\b[^\]\r\n]{0,80}\]/i.test(text);
}

export function documentKind(filename: string): DocumentKind {
  const lower = filename.toLowerCase();
  const kind = (Object.keys(formats) as DocumentKind[]).find((item) => formats[item].extensions.some((extension) => lower.endsWith(extension)));
  if (!kind) throw new JourneyError('Choose an email, PDF, Word document, PNG, or JPEG file.', 400);
  return kind;
}

export function validateDocument(filename: string, body: Buffer) {
  const kind = documentKind(filename);
  if (body.length < 1 || body.length > formats[kind].maxBytes) {
    throw new JourneyError(`Choose a ${kind === 'email' ? '2 MB' : kind === 'png' || kind === 'jpeg' ? '4 MB' : '5 MB'} or smaller nonempty file.`, 400);
  }
  const valid = kind === 'email' ||
    (kind === 'pdf' && body.subarray(0, 5).toString() === '%PDF-') ||
    (kind === 'docx' && body.subarray(0, 2).toString() === 'PK') ||
    (kind === 'png' && body.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) ||
    (kind === 'jpeg' && body[0] === 0xff && body[1] === 0xd8 && body[2] === 0xff);
  if (!valid) throw new JourneyError('The file contents do not match its file type. Choose the original file or a clearer copy.', 400);
  return { kind, mimeType: formats[kind].mimeType };
}

export async function readDocumentText(kind: DocumentKind, body: Buffer): Promise<{ text: string; needsClarification: boolean }> {
  try {
    if (kind === 'email') {
      const raw = body.toString('utf8');
      const divider = raw.search(/\r?\n\r?\n/);
      const text = (divider >= 0 ? raw.slice(divider) : raw).trim();
      return { text, needsClarification: text.length < 12 || hasUnclearPlaceholder(text) };
    }
    if (kind === 'docx') {
      const mammoth = await import('mammoth');
      const result = await mammoth.extractRawText({ buffer: body });
      const text = result.value.trim().slice(0, 100_000);
      return { text, needsClarification: text.length < 12 || hasUnclearPlaceholder(text) };
    }
    if (kind === 'pdf') {
      const { PDFParse } = await import('pdf-parse');
      const parser = new PDFParse({ data: body });
      try {
        const info = await parser.getInfo();
        if (info.total > 20) throw new JourneyError('Choose a PDF with 20 pages or fewer.', 400);
        const result = await parser.getText();
        const text = result.text.trim().slice(0, 100_000);
        return { text, needsClarification: text.length < 12 || hasUnclearPlaceholder(text) };
      } finally { await parser.destroy(); }
    }
    const { createWorker } = await import('tesseract.js');
    const worker = await createWorker('eng', 1, { cachePath: tmpdir() });
    try {
      const result = await worker.recognize(body);
      const text = result.data.text.trim().slice(0, 100_000);
      return { text, needsClarification: text.length < 12 || result.data.confidence < 80 || hasUnclearPlaceholder(text) };
    } finally { await worker.terminate(); }
  } catch (error) {
    if (error instanceof JourneyError) throw error;
    throw new JourneyError('We could not read this document clearly. Try a clearer copy or ask for help.', 422);
  }
}
