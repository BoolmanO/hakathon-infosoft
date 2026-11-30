import { parseFile } from "./parser";
import { saveChunk } from "./storage";
import type { TransactionalRagDatabase } from "./storage";

export interface ImportedDocument {
  documentId: string;
  totalChunks: number;
}

export async function importDocument(
  db: TransactionalRagDatabase,
  courseId: string,
  filename: string,
  bytes: Uint8Array
): Promise<ImportedDocument> {
  const chunks = await parseFile(filename, bytes);

  if (chunks.length === 0) {
    throw new Error("Файл не содержит текста для импорта");
  }

  const documentId = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const fileType = filename
    .slice(filename.lastIndexOf(".") + 1)
    .toLowerCase();

  await db.transaction(async (tx) => {
    await tx.execute(
  `DELETE FROM document_chunks
   WHERE document_id IN (
     SELECT id FROM documents
     WHERE course_id = ? AND filename = ?
    )`,
  [courseId, filename]
    );

        await tx.execute(
        `DELETE FROM documents
        WHERE course_id = ? AND filename = ?`,
        [courseId, filename]
        );
    await tx.execute(
      `INSERT INTO documents
         (id, course_id, filename, file_type, total_chunks, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        documentId,
        courseId,
        filename,
        fileType,
        chunks.length,
        createdAt,
      ]
    );

    for (const chunk of chunks) {
      await saveChunk(tx, documentId, courseId, chunk);
    }
  });

  return {
    documentId,
    totalChunks: chunks.length,
  };
}