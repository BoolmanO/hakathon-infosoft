import { Channel, invoke } from "@tauri-apps/api/core";
import Database from "@tauri-apps/plugin-sql";
import workerUrl from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";
import { chat } from "./llm";
import { importBatch, type ImportFile, type ImportResult } from "../services/rag/importBatch";
import { importDocument, type AtomicDocumentStore, type PreparedDocument } from "../services/rag/importDocuments";
import { createLessonSourceProvider } from "../services/rag/lessonSources";
import { readCitationExcerpt } from "../services/rag/citationExcerpt";
import type { LessonCitation } from "../providers/types";
import { parseFile } from "../services/rag/parser";
import { collectPlanningSources, type PlanningSource } from "../services/rag/planningSources";
import type { ParsedChunk, RequestPdfOcr } from "../services/rag/parser";
import type { ImportProgress } from "../services/rag/progress";

const database = () => Database.get("sqlite:kerno.db");
const pendingImports = new Map<string, Promise<ImportResult[]>>();
const libraryId = "kerno-library";

type OcrDestination = { baseUrl: string; model: string };

export type ConfirmPdfOcr = (request: OcrDestination & {
  filename: string;
  pageCount: number;
}) => boolean | Promise<boolean>;

/** Фронтенд показывает вопрос о передаче страниц провайдеру и возвращает решение пользователя. */
function pdfOcrRequest(confirm?: ConfirmPdfOcr): RequestPdfOcr | undefined {
  if (!confirm) return undefined;
  return async (filename, pages) => {
    const destination = await invoke<OcrDestination>("pdf_ocr_destination");
    if (await confirm({ ...destination, filename, pageCount: pages.length }) !== true) return null;

    const sessionId = crypto.randomUUID();
    await invoke<void>("authorize_pdf_ocr", { confirmedDestination: destination, pages, sessionId });
    return {
      recognizePage: (pageNumber, image) => invoke<string>("recognize_pdf_page", { sessionId, pageNumber, image }),
      close: () => invoke<void>("finish_pdf_ocr", { sessionId }),
    };
  };
}

async function configurePdfWorker(filename: string) {
  if (filename.toLowerCase().endsWith(".pdf")) {
    const { setPdfWorkerSource } = await import("../services/rag/pdfParser");
    setPdfWorkerSource(workerUrl);
  }
}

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

/**
 * Событие «состав базы знаний изменился».
 *
 * Документы удаляются и добавляются из разных мест (окно создания курса,
 * боковая «База знаний»), поэтому все списки должны узнавать об изменении
 * сразу, а не ждать следующего запуска приложения.
 */
const documentListeners = new Set<() => void>();

export function subscribeDocumentsChanged(listener: () => void) {
  documentListeners.add(listener);
  return () => {
    documentListeners.delete(listener);
  };
}

function notifyDocumentsChanged() {
  for (const listener of documentListeners) listener();
}

export async function listDocuments(courseId: string): Promise<KnowledgeDocument[]> {
  // При переходе между экранами дождаться импорта, начатого в другом представлении.
  await pendingImports.get(courseId)?.catch(() => undefined);
  return database().select(
    `SELECT d.id, d.filename, d.total_chunks FROM documents AS d
     JOIN course_documents AS cd ON cd.document_id = d.id
     WHERE cd.course_id = ? ORDER BY d.created_at, d.id`,
    [courseId],
  );
}

export async function listLibraryBooks(): Promise<KnowledgeDocument[]> {
  await pendingImports.get(libraryId)?.catch(() => undefined);
  return database().select(
    "SELECT id, filename, total_chunks FROM documents WHERE course_id = ? ORDER BY filename, id",
    [libraryId],
  );
}

/**
 * Все имеющиеся документы-лекции, независимо от того, к какому курсу они загружены.
 * Окно «База знаний» при создании курса должно видеть и общую библиотеку,
 * и файлы, ранее добавленные в конкретные курсы.
 */
export async function listAvailableBooks(): Promise<KnowledgeDocument[]> {
  // Ждём все начатые импорты, а не только библиотечные: файл мог добавляться
  // в базу знаний конкретного курса, и до завершения он ещё не в documents.
  await Promise.all([...pendingImports.values()].map((pending) => pending.catch(() => undefined)));
  return database().select(
    `SELECT d.id, d.filename, d.total_chunks
     FROM documents AS d
     WHERE d.total_chunks > 0
     ORDER BY d.filename, d.id`,
  );
}

export function importLibraryFiles(
  files: readonly ImportFile[],
  onProgress: (progress: ImportProgress, file: ImportFile, index: number) => void = () => {},
  confirmOcr?: ConfirmPdfOcr,
): Promise<ImportResult[]> {
  return importKnowledgeFiles(libraryId, files, onProgress, confirmOcr);
}

/** Удаление документа из базы знаний: связи, фрагменты и сам документ. */
export async function deleteDocument(documentId: string): Promise<void> {
  try {
    await invoke("delete_rag_document", { documentId });
  } catch (error) {
    throw new Error(typeof error === "string" ? error : "Не удалось удалить документ.");
  }
  // Сообщаем всем спискам, что документ удалён.
  notifyDocumentsChanged();
}

export async function attachLibraryBooks(courseId: string, documentIds: readonly string[]): Promise<void> {
  try {
    await invoke("attach_library_books", { courseId, documentIds });
  } catch (error) {
    throw new Error(typeof error === "string" ? error : "Не удалось подключить учебники к курсу.");
  }
}

export async function loadLibraryPlanningSources(documentIds: readonly string[]): Promise<PlanningSource[]> {
  const books = [];
  for (const id of new Set(documentIds)) {
    const [book] = await database().select<{ filename: string }[]>(
      "SELECT filename FROM documents WHERE id = ?",
      [id],
    );
    if (!book) throw new Error("Выбранный документ не найден в базе знаний.");
    const chunks = await database().select<ParsedChunk[]>(
      `WITH positions AS (
         SELECT id, row_number() OVER (ORDER BY id) AS position, count(*) OVER () AS total
         FROM document_chunks WHERE document_id = ?
       )
       SELECT c.content, c.page_number
       FROM positions AS p JOIN document_chunks AS c ON c.id = p.id
       WHERE p.total <= 8 OR p.position <= 2
          OR (p.position - 2) * 6 / (p.total - 2) > (p.position - 3) * 6 / (p.total - 2)
       ORDER BY p.position`,
      [id],
    );
    if (!chunks.length) throw new Error(`В учебнике «${book.filename}» нет сохранённого текста.`);
    books.push({ filename: book.filename, chunks });
  }
  return collectPlanningSources(books);
}

export async function importKnowledgeFiles(
  courseId: string,
  files: readonly ImportFile[],
  onProgress: (progress: ImportProgress, file: ImportFile, index: number) => void,
  confirmOcr?: ConfirmPdfOcr,
) {
  if (pendingImports.has(courseId)) throw new Error("В этом курсе уже идёт импорт файлов.");
  const pending = importBatch(files, async (file, index) => {
    const bytes = await file.read();
    await configurePdfWorker(file.name);
    await importDocument(
      documentStore, courseId, file.name, bytes,
      (progress) => onProgress(progress, file, index),
      pdfOcrRequest(confirmOcr),
    );
  });
  pendingImports.set(courseId, pending);
  try {
    return await pending;
  } finally {
    pendingImports.delete(courseId);
    // После импорта состав базы знаний изменился.
    notifyDocumentsChanged();
  }
}

export type CourseBook = Pick<PreparedDocument, "filename" | "fileType" | "chunks">;

export async function readCourseBook(file: File, confirmOcr?: ConfirmPdfOcr): Promise<CourseBook> {
  try {
    await configurePdfWorker(file.name);
    const chunks = await parseFile(file.name, new Uint8Array(await file.arrayBuffer()), undefined, pdfOcrRequest(confirmOcr));
    if (!chunks.length) throw new Error("В файле нет текста.");
    const fileType = file.name.slice(file.name.lastIndexOf(".") + 1).toLowerCase();
    return { filename: file.name, fileType, chunks };
  } catch (error) {
    const message = error instanceof Error ? error.message : error;
    throw new Error(`${file.name} — ${typeof message === "string" ? message : "не удалось прочитать файл."}`);
  }
}

export async function saveCourseBooks(courseId: string, books: readonly CourseBook[]) {
  for (const book of books) {
    try {
      await documentStore.replaceDocument({
        ...book, courseId, documentId: crypto.randomUUID(), createdAt: new Date().toISOString(),
      }, () => {});
    } catch (error) {
      throw new Error(`${book.filename} — ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}

export const getLessonSources = createLessonSourceProvider(
  { select: (query, values) => database().select(query, values) },
  (messages) => chat(messages, "fast"),
);

export function getCitationExcerpt(courseId: string, citation: LessonCitation): Promise<string | null> {
  return readCitationExcerpt({ select: (query, values) => database().select(query, values) }, courseId, citation);
}
