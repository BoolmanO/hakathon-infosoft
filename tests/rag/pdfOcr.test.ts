import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { importDocument } from "../../src/services/rag/importDocuments";
import { parseFile } from "../../src/services/rag/parser";

function imageOnlyPdf(): Uint8Array {
  const content = "q 128 0 0 128 0 0 cm /Scan Do Q\n";
  const image = "00FF00FF>";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Count 1 /Kids [3 0 R] >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 128 128] /Contents 4 0 R /Resources << /XObject << /Scan 5 0 R >> >> >>",
    `<< /Length ${content.length} >>\nstream\n${content}endstream`,
    `<< /Type /XObject /Subtype /Image /Width 2 /Height 2 /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /ASCIIHexDecode /Length ${image.length} >>\nstream\n${image}\nendstream`,
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = objects.map((object, index) => {
    const offset = pdf.length;
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(pdf);
}

test("A PDF with a text layer never asks to send page images", async () => {
  const bytes = await readFile(new URL("../../fixtures/proizvodnye.pdf", import.meta.url));
  const chunks = await parseFile("book.pdf", new Uint8Array(bytes), undefined, async () => {
    assert.fail("OCR should not be requested for a text PDF");
  });
  assert.ok(chunks.some(({ page_number }) => page_number === 2));
});

test("Rejecting OCR for a scan leaves the library untouched", async () => {
  let requested = 0;
  await assert.rejects(importDocument({
    async replaceDocument() { assert.fail("Unexpected document write"); },
  }, "course", "scan.pdf", imageOnlyPdf(), undefined, async (filename, pageCount) => {
    requested++;
    assert.equal(filename, "scan.pdf");
    assert.equal(pageCount, 1);
    return null;
  }), /Распознавание отменено/);
  assert.equal(requested, 1);
});
