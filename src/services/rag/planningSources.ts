import type { ParsedChunk } from "./parser";

export type PlanningSource = {
  filename: string;
  excerpts: ParsedChunk[];
};

export function collectPlanningSources(
  books: readonly { filename: string; chunks: ParsedChunk[] }[],
): PlanningSource[] {
  if (!books.length) return [];
  const budgetPerBook = Math.floor(24_000 / books.length);
  return books.map(({ filename, chunks }) => {
    const count = Math.min(chunks.length, 8);
    const excerptSize = Math.floor(budgetPerBook / Math.max(1, count));
    const excerpts = Array.from({ length: count }, (_, index) => {
      // Начало книги даёт шанс захватить оглавление. Остальные выдержки распределены по книге.
      const position = index < 2 ? index : 1 + Math.round((chunks.length - 2) * (index - 1) / (count - 2));
      const { content, page_number } = chunks[position];
      return { content: content.slice(0, excerptSize), page_number };
    });
    return { filename, excerpts };
  });
}
