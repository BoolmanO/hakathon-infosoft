import { getDocument, GlobalWorkerOptions } from "pdfjs-dist/legacy/build/pdf.mjs";
import { chunkText } from "./chunker";
import type { ParsedChunk } from "./parser";
import type { OnImportProgress } from "./progress";

export function setPdfWorkerSource(url: string) {
  GlobalWorkerOptions.workerSrc = url;
}

export async function parsePdf(
  bytes: Uint8Array,
  onProgress?: OnImportProgress
): Promise<ParsedChunk[]> {
  const loadingTask = getDocument({
    data: bytes.slice(),
  });

  try {
    const pdf = await loadingTask.promise;
    const chunks: ParsedChunk[] = [];

    onProgress?.({
      stage: "parsing",
      completed: 0,
      total: pdf.numPages,
    });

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
      onProgress?.({
        stage: "parsing",
        completed: pageNumber,
        total: pdf.numPages,
      });
    }

    if (chunks.length === 0) {
      throw new Error("PDF не содержит текстового слоя. Для сканов требуется OCR.");
    }

    return chunks;
  } finally {
    await loadingTask.destroy();
  }
}
