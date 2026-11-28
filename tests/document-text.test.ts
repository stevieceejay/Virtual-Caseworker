import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import JSZip from 'jszip';
import { documentKind, readDocumentText, validateDocument } from '../lib/document-text.ts';

test('document type checks reject renamed or empty files', () => {
  assert.equal(documentKind('fictional-order.PDF'), 'pdf');
  assert.throws(() => validateDocument('fake.pdf', Buffer.from('not a pdf')), /do not match/);
  assert.throws(() => validateDocument('empty.png', Buffer.alloc(0)), /nonempty/);
  assert.throws(() => documentKind('unsafe.html'), /Choose an email/);
});

test('fictional email and text PDF retain source wording without guessing', async () => {
  const email = Buffer.from('Subject: Fictional notice\r\n\r\nAttend fictional orientation on December 4.');
  assert.deepEqual(await readDocumentText('email', email), { text: 'Attend fictional orientation on December 4.', needsClarification: false });
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([612, 792]);
  page.drawText('Fictional supervision term: 12 months.', { x: 50, y: 700, font: await pdf.embedFont(StandardFonts.Helvetica) });
  const bytes = Buffer.from(await pdf.save());
  validateDocument('fictional-conditions.pdf', bytes);
  const read = await readDocumentText('pdf', bytes);
  assert.match(read.text, /Fictional supervision term: 12 months/);
  assert.equal(read.needsClarification, false);
});

test('fictional Word document text can be reviewed', async () => {
  const zip = new JSZip();
  zip.file('[Content_Types].xml', '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  zip.file('_rels/.rels', '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  zip.file('word/document.xml', '<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Fictional check-in every Friday.</w:t></w:r></w:p></w:body></w:document>');
  const bytes = await zip.generateAsync({ type: 'nodebuffer' });
  validateDocument('fictional-conditions.docx', bytes);
  const read = await readDocumentText('docx', bytes);
  assert.match(read.text, /Fictional check-in every Friday/);
  assert.equal(read.needsClarification, false);
});

test('photo headers are checked before storage', () => {
  const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), Buffer.alloc(12)]);
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);
  assert.equal(validateDocument('fictional-photo.png', png).kind, 'png');
  assert.equal(validateDocument('fictional-photo.jpeg', jpeg).kind, 'jpeg');
  assert.throws(() => validateDocument('fictional-photo.jpeg', png), /do not match/);
});
