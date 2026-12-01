export interface SearchChunk {
  id: number;
  content: string;
  filename: string;
  page_number: number | null;
  score: number;
}

export interface RagSearchDatabase {
  select<T>(query: string, values: unknown[]): Promise<T>;
}

export async function searchChunks(
  db: RagSearchDatabase,
  courseId: string,
  terms: string[]
): Promise<SearchChunk[]> {
  const cleanedTerms = terms
    .map((term) => term.trim())
    .filter((term) => term.length > 0);

  if (cleanedTerms.length === 0) {
    return [];
  }

  const query = cleanedTerms
    .map((term) => `"${term.replace(/"/g, '""')}"`)
    .join(" OR ");

  return db.select<SearchChunk[]>(
    `SELECT
       c.id,
       c.content,
       d.filename,
       c.page_number,
       bm25(chunks_fts) AS score
     FROM chunks_fts
     JOIN document_chunks AS c ON c.id = chunks_fts.rowid
     JOIN documents AS d ON d.id = c.document_id
     JOIN course_documents AS cd ON cd.document_id = d.id
     WHERE chunks_fts MATCH ?
       AND cd.course_id = ?
     ORDER BY score ASC, c.id ASC
     LIMIT 6`,
    [query, courseId]
  );
}
