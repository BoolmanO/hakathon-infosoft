import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { importDocument } from "../../src/services/rag/importDocuments";
import { parseFile } from "../../src/services/rag/parser";

function scanPdf(withTextPage = false): Uint8Array {
  const content = "q 128 0 0 128 0 0 cm /Scan Do Q\n";
  const image = "00FF00FF>";
  const text = "BT /F1 14 Tf 10 60 Td (Text layer) Tj ET\n";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    withTextPage ? "<< /Type /Pages /Count 2 /Kids [6 0 R 3 0 R] >>" : "<< /Type /Pages /Count 1 /Kids [3 0 R] >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 128 128] /Contents 4 0 R /Resources << /XObject << /Scan 5 0 R >> >> >>",
    `<< /Length ${content.length} >>\nstream\n${content}endstream`,
    `<< /Type /XObject /Subtype /Image /Width 2 /Height 2 /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /ASCIIHexDecode /Length ${image.length} >>\nstream\n${image}\nendstream`,
  ];
  if (withTextPage) {
    objects.push(
      "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 128 128] /Contents 7 0 R /Resources << /Font << /F1 8 0 R >> >> >>",
      `<< /Length ${text.length} >>\nstream\n${text}endstream`,
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    );
  }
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
  }, "course", "scan.pdf", scanPdf(), undefined, async (filename, pages) => {
    requested++;
    assert.equal(filename, "scan.pdf");
    assert.deepEqual(pages, [1]);
    return null;
  }), /Распознавание отменено/);
  assert.equal(requested, 1);
});

test("A mixed PDF requests OCR only for pages without text", async () => {
  await assert.rejects(parseFile("mixed.pdf", scanPdf(true), undefined, async (filename, pages) => {
    assert.equal(filename, "mixed.pdf");
    assert.deepEqual(pages, [2]);
    return null;
  }), /Распознавание отменено/);
});
