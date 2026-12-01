import type { ParsedChunk } from "./parser";

export interface RagDatabase {
  execute(
    query: string,
    values: unknown[]
  ): Promise<unknown>;
}

export interface TransactionalRagDatabase extends RagDatabase {
  transaction(
    work: (tx: RagDatabase) => Promise<void>
  ): Promise<void>;
}
export async function saveChunk(
  db: RagDatabase,
  documentId: string,
  courseId: string,
  chunk: ParsedChunk
): Promise<void> {
  await db.execute(
    `INSERT INTO document_chunks
      (document_id, course_id, page_number, content)
     VALUES (?, ?, ?, ?)`,
    [
      documentId,
      courseId,
      chunk.page_number,
      chunk.content,
    ]
  );
}

export async function saveChunks(
  db: TransactionalRagDatabase,
  documentId: string,
  courseId: string,
  chunks: ParsedChunk[]
): Promise<void> {
  if (chunks.length === 0) {
    return;
  }

  await db.transaction(async (tx) => {
    for (const chunk of chunks) {
      await saveChunk(tx, documentId, courseId, chunk);
    }

    await tx.execute(
      `UPDATE documents
       SET total_chunks = total_chunks + ?
       WHERE id = ?`,
      [chunks.length, documentId]
    );
  });
}