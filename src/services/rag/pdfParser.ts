import { getDocument, GlobalWorkerOptions, type PDFPageProxy } from "pdfjs-dist/legacy/build/pdf.mjs";
import { chunkText } from "./chunker";
import type { ParsedChunk, PdfOcrSession } from "./parser";
import type { OnImportProgress } from "./progress";

export function setPdfWorkerSource(url: string) {
  GlobalWorkerOptions.workerSrc = url;
}

async function renderOcrImage(page: PDFPageProxy): Promise<string> {
  const original = page.getViewport({ scale: 1 });
  const scale = Math.min(3, 2400 / Math.max(original.width, original.height));
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  try {
    await page.render({ canvas, viewport, background: "#ffffff" }).promise;
    return canvas.toDataURL("image/jpeg", 0.9);
  } finally {
    canvas.width = 0;
    canvas.height = 0;
    page.cleanup();
  }
}

export async function parsePdf(
  bytes: Uint8Array,
  onProgress?: OnImportProgress,
  authorizeOcr?: (pageCount: number) => Promise<PdfOcrSession | null>,
): Promise<ParsedChunk[]> {
  const loadingTask = getDocument({
    data: bytes.slice(),
  });

  try {
    const pdf = await loadingTask.promise;
    const chunks: ParsedChunk[] = [];
    const appendPageText = (text: string, pageNumber: number) => {
      for (const fragment of chunkText(text)) {
        chunks.push({ content: fragment, page_number: pageNumber });
      }
    };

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

      appendPageText(text, pageNumber);
      onProgress?.({
        stage: "parsing",
        completed: pageNumber,
        total: pdf.numPages,
      });
    }

    if (chunks.length === 0) {
      if (!authorizeOcr) throw new Error("PDF не содержит текстового слоя. Для сканов требуется OCR.");
      const session = await authorizeOcr(pdf.numPages);
      if (!session) throw new Error("Распознавание отменено. Учебник не добавлен.");
      try {
        onProgress?.({ stage: "parsing", completed: 0, total: pdf.numPages });
        for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
          const image = await renderOcrImage(await pdf.getPage(pageNumber));
          appendPageText(await session.recognizePage(pageNumber, image), pageNumber);
          onProgress?.({ stage: "parsing", completed: pageNumber, total: pdf.numPages });
        }
      } finally {
        await session.close().catch(() => undefined);
      }
      if (!chunks.length) throw new Error("Модель не нашла текст на страницах PDF.");
    }

    return chunks;
  } finally {
    await loadingTask.destroy();
  }
}
