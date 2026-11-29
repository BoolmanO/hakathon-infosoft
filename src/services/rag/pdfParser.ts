import { getDocument } from "pdfjs-dist";
import { chunkText } from "./chunker";
import type { ParsedChunk } from "./parser";

export async function parsePdf(
  bytes: Uint8Array
): Promise<ParsedChunk[]> {
  const loadingTask = getDocument({
    data: bytes.slice(),
  });

  try {
    const pdf = await loadingTask.promise;
    const chunks: ParsedChunk[] = [];

    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
      const page = await pdf.getPage(pageNumber);
      const textContent = await page.getTextContent();
      const text = textContent.items
        .map((item) => {
          if ("str" in item) {
            return item.str + (item.hasEOL ? "\n" : " ");
          }

          return "";
        })
        .join("");

      const fragments = chunkText(text);

      for (const fragment of fragments) {
        chunks.push({
          content: fragment,
          page_number: pageNumber,
        });
      }
    }

    if (chunks.length === 0) {
      throw new Error("PDF не содержит текстового слоя. Для сканов требуется OCR.");
    }

    return chunks;
  } finally {
    await loadingTask.destroy();
  }
}
