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
  authorizeOcr?: (pages: number[]) => Promise<PdfOcrSession | null>,
): Promise<ParsedChunk[]> {
  const loadingTask = getDocument({
    data: bytes.slice(),
  });

  try {
    const pdf = await loadingTask.promise;
    const chunks: (ParsedChunk & { page_number: number })[] = [];
    const scanPages: number[] = [];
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

      if (text.trim()) appendPageText(text, pageNumber);
      else scanPages.push(pageNumber);
      onProgress?.({
        stage: "parsing",
        completed: pageNumber,
        total: pdf.numPages,
      });
    }

    if (scanPages.length) {
      if (!authorizeOcr) throw new Error("В PDF есть страницы без текстового слоя. Для сканов требуется OCR.");
      const session = await authorizeOcr(scanPages);
      if (!session) throw new Error("Распознавание отменено. Учебник не добавлен.");
      try {
        onProgress?.({ stage: "recognizing", completed: 0, total: scanPages.length });
        for (const [index, pageNumber] of scanPages.entries()) {
          const image = await renderOcrImage(await pdf.getPage(pageNumber));
          appendPageText(await session.recognizePage(pageNumber, image), pageNumber);
          onProgress?.({ stage: "recognizing", completed: index + 1, total: scanPages.length });
        }
      } finally {
        await session.close().catch(() => undefined);
      }
      if (!chunks.length) throw new Error("Модель не нашла текст на страницах PDF.");
      chunks.sort((left, right) => left.page_number - right.page_number);
    }

    return chunks;
  } finally {
    await loadingTask.destroy();
  }
}
