import { parseFile } from "./parser";
import { saveChunk } from "./storage";
import type { TransactionalRagDatabase } from "./storage";
import type { OnImportProgress } from "./progress";
import type { ParsedChunk, RequestPdfOcr } from "./parser";

export interface PreparedDocument {
  documentId: string;
  courseId: string;
  filename: string;
  fileType: string;
  createdAt: string;
  chunks: ParsedChunk[];
}

// В Tauri транзакцией управляет Rust на одном соединении SQLite.
export interface AtomicDocumentStore {
  replaceDocument(document: PreparedDocument, onProgress: OnImportProgress): Promise<void>;
}

export interface ImportedDocument {
  documentId: string;
  totalChunks: number;
}

export async function importDocument(
  db: TransactionalRagDatabase | AtomicDocumentStore,
  courseId: string,
  filename: string,
  bytes: Uint8Array,
  onProgress?: OnImportProgress,
  requestOcr?: RequestPdfOcr,
): Promise<ImportedDocument> {
  const notify: OnImportProgress = (progress) => {
    try {
      onProgress?.(progress);
    } catch (error) {
      console.warn("Не удалось обновить прогресс импорта", error);
    }
  };

  const chunks = await parseFile(filename, bytes, notify, requestOcr);

  if (chunks.length === 0) {
    throw new Error("Файл не содержит текста для импорта");
  }

  const documentId = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const fileType = filename
    .slice(filename.lastIndexOf(".") + 1)
    .toLowerCase();

  if ("replaceDocument" in db) {
    await db.replaceDocument({ documentId, courseId, filename, fileType, createdAt, chunks }, notify);
  } else {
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

      let savedChunks = 0;

      notify({
        stage: "saving",
        completed: 0,
        total: chunks.length,
      });

      for (const chunk of chunks) {
        await saveChunk(tx, documentId, courseId, chunk);

        savedChunks++;

        notify({
          stage: "saving",
          completed: savedChunks,
          total: chunks.length,
        });
      }
    });
  }

  notify({
    stage: "done",
    completed: chunks.length,
    total: chunks.length,
  });

  return {
    documentId,
    totalChunks: chunks.length,
  };
}
