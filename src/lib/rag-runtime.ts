import { Channel, invoke } from "@tauri-apps/api/core";
import Database from "@tauri-apps/plugin-sql";
import workerUrl from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";
import { chat } from "./llm";
import { importDocument, type AtomicDocumentStore } from "../services/rag/importDocuments";
import { createLessonSourceProvider } from "../services/rag/lessonSources";
import type { ImportProgress } from "../services/rag/progress";

const database = () => Database.get("sqlite:kerno.db");
const pendingImports = new Map<string, Promise<void>>();

const documentStore: AtomicDocumentStore = {
  async replaceDocument(document, notify) {
    const onProgress = new Channel<ImportProgress>();
    onProgress.onmessage = notify;
    try {
      await invoke("replace_rag_document", { document, onProgress });
    } finally {
      onProgress.onmessage = () => {};
    }
  },
};

export interface KnowledgeDocument {
  id: string;
  filename: string;
  total_chunks: number;
}

export async function listDocuments(courseId: string): Promise<KnowledgeDocument[]> {
  // При переходе между экранами дождаться импорта, начатого в другом представлении.
  await pendingImports.get(courseId)?.catch(() => undefined);
  return database().select(
    "SELECT id, filename, total_chunks FROM documents WHERE course_id = ? ORDER BY created_at, id",
    [courseId],
  );
}

export async function importKnowledgeFiles(
  courseId: string,
  files: File[],
  onProgress: (progress: ImportProgress, file: File, index: number) => void,
) {
  if (pendingImports.has(courseId)) throw new Error("В этом курсе уже идёт импорт файлов.");
  const pending = (async () => {
    for (const [index, file] of files.entries()) {
      if (file.name.toLowerCase().endsWith(".pdf")) {
        const { setPdfWorkerSource } = await import("../services/rag/pdfParser");
        setPdfWorkerSource(workerUrl);
      }
      const bytes = new Uint8Array(await file.arrayBuffer());
      await importDocument(documentStore, courseId, file.name, bytes, (progress) => onProgress(progress, file, index));
    }
  })();
  pendingImports.set(courseId, pending);
  try {
    await pending;
  } catch (error) {
    if (typeof error === "string") throw new Error(error);
    throw error;
  } finally {
    pendingImports.delete(courseId);
  }
}

export const getLessonSources = createLessonSourceProvider(
  { select: (query, values) => database().select(query, values) },
  (messages) => chat(messages, "fast"),
);
