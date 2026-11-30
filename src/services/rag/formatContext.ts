import type { SearchChunk } from "./search";

export function formatContext(chunks: SearchChunk[]): string {
  return chunks
    .map((chunk) => {
      const source = chunk.page_number === null
        ? `[source: ${chunk.filename}]`
        : `[source: ${chunk.filename}, page: ${chunk.page_number}]`;

      return `${source}\n${chunk.content}`;
    })
    .join("\n\n---\n\n");
}