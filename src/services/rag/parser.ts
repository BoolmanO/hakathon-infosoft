import { chunkText } from "./chunker";
import type { OnImportProgress } from "./progress";

export interface ParsedChunk {
  content: string;
  page_number: number | null;
}

export interface PdfOcrSession {
  recognizePage(pageNumber: number, image: string): Promise<string>;
  close(): Promise<void>;
}

export type RequestPdfOcr = (filename: string, pageCount: number) => Promise<PdfOcrSession | null>;

export async function parseFile(
  filename: string,
  bytes: Uint8Array,
  onProgress?: OnImportProgress,
  requestOcr?: RequestPdfOcr,
): Promise<ParsedChunk[]> {
  const lowerFilename = filename.toLowerCase();

  if (lowerFilename.endsWith(".pdf")) {
    const { parsePdf } = await import("./pdfParser");
    return parsePdf(bytes, onProgress, requestOcr && ((pageCount) => requestOcr(filename, pageCount)));
  }

  if (
    !lowerFilename.endsWith(".txt") &&
    !lowerFilename.endsWith(".md")
  ) {
    throw new Error("Поддерживаются только .txt, .md и .pdf файлы");
  }

  onProgress?.({ stage: "parsing", completed: 0, total: 1 });

  const text = new TextDecoder("utf-8").decode(bytes);
  const fragments = chunkText(text);

  const chunks = fragments.map((fragment) => ({
    content: fragment,
    page_number: null,
  }));

  onProgress?.({ stage: "parsing", completed: 1, total: 1 });

  return chunks;
}
