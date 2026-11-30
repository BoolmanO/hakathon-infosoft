import { chunkText } from "./chunker";
import { parsePdf } from "./pdfParser";
import type { OnImportProgress } from "./progress";

export interface ParsedChunk {
  content: string;
  page_number: number | null;
}

export async function parseFile(
  filename: string,
  bytes: Uint8Array,
  onProgress?: OnImportProgress
): Promise<ParsedChunk[]> {
  const lowerFilename = filename.toLowerCase();
  if (lowerFilename.endsWith(".pdf")) {
    return parsePdf(bytes, onProgress);
    }   
  if (
    !lowerFilename.endsWith(".txt") &&
    !lowerFilename.endsWith(".md")
  ) {
    throw new Error("Пока поддерживаются только .txt;.md файлы и .pdf");
  }

  const text = new TextDecoder("utf-8").decode(bytes);
  const fragments = chunkText(text);

  return fragments.map((fragment) => ({
    content: fragment,
    page_number: null,
  }));
}
