import { chunkText } from "./chunker";
import { parsePdf } from "./pdfParser";

export interface ParsedChunk {
  content: string;
  page_number: number | null;
}

export async function parseFile(
  filename: string,
  bytes: Uint8Array
): Promise<ParsedChunk[]> {
  const lowerFilename = filename.toLowerCase();

  if (lowerFilename.endsWith(".pdf")) {
    return parsePdf(bytes);
  }

  if (
    !lowerFilename.endsWith(".txt") &&
    !lowerFilename.endsWith(".md")
  ) {
    throw new Error("Поддерживаются только .txt, .md и .pdf файлы");
  }

  const text = new TextDecoder("utf-8").decode(bytes);
  const fragments = chunkText(text);

  return fragments.map((fragment) => ({
    content: fragment,
    page_number: null,
  }));
}
