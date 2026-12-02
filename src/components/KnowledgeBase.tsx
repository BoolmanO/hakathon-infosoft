import Upload from "lucide-react/icons/upload";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { basename } from "@tauri-apps/api/path";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { importKnowledgeFiles, importLibraryFiles, listAvailableBooks, listDocuments, subscribeDocumentsChanged, type ConfirmPdfOcr, type KnowledgeDocument } from "@/lib/rag-runtime";
import { listKnowledgeFiles, loadKnowledgeFile, type KnowledgeFile } from "@/lib/knowledge-files";

const progressLabels = {
  parsing: "Чтение файла",
  recognizing: "Распознавание страниц",
  saving: "Сохранение",
  done: "Готово",
} as const;

export function KnowledgeBase({ courseId }: { courseId?: string }) {
  const titleId = useId();
  const statusId = useId();
  const dropArea = useRef<HTMLElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const picker = useRef<HTMLDivElement>(null);
  const ocrPrompt = useRef<HTMLDivElement>(null);
  const resolveOcr = useRef<((approved: boolean) => void) | null>(null);
  const restoreFocus = useRef(false);
  const saving = useRef(false);
  const active = useRef(true);
  const [files, setFiles] = useState<KnowledgeDocument[]>([]);
  const [legacyFiles, setLegacyFiles] = useState<KnowledgeFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [dragging, setDragging] = useState(false);
  const [status, setStatus] = useState("");
  const [progressValue, setProgressValue] = useState<number>();
  const [ocrRequest, setOcrRequest] = useState<Parameters<ConfirmPdfOcr>[0]>();
  const desktop = isTauri();

  const loadDocuments = useCallback(() => courseId ? listDocuments(courseId) : listAvailableBooks(), [courseId]);

  useEffect(() => {
    let mounted = true;
    active.current = true;
    if (!desktop) {
      setLoading(false);
      setStatus("Импорт учебников доступен в приложении Kerno.");
      return;
    }
    loadDocuments()
      .then((files) => {
        if (mounted) setFiles(files);
      })
      .catch(() => {
        if (mounted) setStatus("Не удалось прочитать список файлов.");
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    // Обновляем список сразу после удаления документа в любом окне приложения.
    const unsubscribe = subscribeDocumentsChanged(() => {
      loadDocuments().then(
        (files) => { if (mounted) setFiles(files); },
        () => undefined,
      );
    });
    void listKnowledgeFiles().then((files) => {
      if (mounted) setLegacyFiles(files);
    }).catch(() => {
      if (mounted) setStatus("Не удалось прочитать ранее добавленные файлы.");
    });
    return () => {
      mounted = false;
      active.current = false;
      resolveOcr.current?.(false);
      resolveOcr.current = null;
      unsubscribe();
    };
  }, [desktop, loadDocuments]);

  useEffect(() => {
    if (ocrRequest) ocrPrompt.current?.querySelector("button")?.focus();
    if (!loading && restoreFocus.current) {
      restoreFocus.current = false;
      if (document.activeElement === document.body) picker.current?.querySelector("button")?.focus();
    }
  }, [loading, ocrRequest]);

  const confirmOcr = useCallback<ConfirmPdfOcr>((request) => {
    if (!active.current) return false;
    return new Promise<boolean>((resolve) => {
      resolveOcr.current = resolve;
      setOcrRequest(request);
    });
  }, []);

  function finishOcrConfirmation(approved: boolean) {
    restoreFocus.current = true;
    resolveOcr.current?.(approved);
    resolveOcr.current = null;
    setOcrRequest(undefined);
  }

  const importFiles = useCallback(async (selection: File[] | (() => Promise<File[]>)) => {
    if (!desktop || saving.current) return;
    saving.current = true;
    setLoading(true);
    setStatus("");
    try {
      const files = typeof selection === "function" ? await selection() : selection;
      if (!files.length) return;
      const updateProgress: Parameters<typeof importLibraryFiles>[1] = (progress, file, index) => {
        if (!active.current) return;
        const stage = progressLabels[progress.stage];
        setStatus(`${index + 1}/${files.length} · ${file.name} · ${stage} ${progress.completed}/${progress.total}`);
        setProgressValue(100 * progress.completed / progress.total);
      };
      if (courseId) await importKnowledgeFiles(courseId, files, updateProgress, confirmOcr);
      else await importLibraryFiles(files, updateProgress, confirmOcr);
      if (active.current) setStatus(`Добавлено файлов: ${files.length}.`);
    } catch (error) {
      if (active.current) setStatus(error instanceof Error ? error.message : typeof error === "string" ? error : "Не удалось добавить файлы.");
    } finally {
      try {
        const documents = await loadDocuments();
        if (active.current) setFiles(documents);
      } catch {
        if (active.current) setStatus((message) => `${message} Не удалось обновить список файлов.`.trim());
      }
      saving.current = false;
      if (active.current) {
        setProgressValue(undefined);
        setLoading(false);
      }
    }
  }, [confirmOcr, courseId, desktop, loadDocuments]);

  useEffect(() => {
    if (!desktop || loading) return;

    const subscription = getCurrentWebview().onDragDropEvent(({ payload }) => {
      if (payload.type === "leave") {
        setDragging(false);
        return;
      }

      const { x, y } = payload.position;
      // GTK reports widget coordinates in logical pixels, while WebView2 uses physical pixels.
      const scale = navigator.userAgent.includes("Linux") ? 1 : window.devicePixelRatio;
      const target = document.elementFromPoint(x / scale, y / scale);
      const inside = target !== null && dropArea.current?.closest("main")?.contains(target);
      setDragging(Boolean(inside) && payload.type !== "drop");

      if (inside && payload.type === "drop" && payload.paths.length) {
        void importFiles(async () => Promise.all([...new Set(payload.paths)].map(async (path) => {
          const [name, bytes] = await Promise.all([
            basename(path),
            invoke<ArrayBuffer>("read_dropped_document", { path }),
          ]);
          return new File([bytes], name);
        })));
      }
    });
    void subscription.catch(() => {
      if (active.current) setStatus("Перетаскивание недоступно. Файлы можно добавить кнопкой «Выбрать файлы».");
    });
    return () => { void subscription.then((unlisten) => unlisten()).catch(() => undefined); };
  }, [desktop, importFiles, loading]);

  async function importLegacyFile(id: number) {
    try {
      const file = await loadKnowledgeFile(id);
      if (active.current) await importFiles([file]);
    } catch (error) {
      if (active.current) setStatus(error instanceof Error ? error.message : "Не удалось прочитать файл.");
    }
  }

  return (
    <section ref={dropArea} aria-labelledby={titleId} className="min-w-0 flex-1">
      <h1 id={titleId} className="page-title mb-(--space-24)">База знаний</h1>

      <div
        ref={picker}
        className={`flex flex-col items-center gap-(--space-6) rounded-16 border border-dashed p-(--space-12) text-center sm:p-(--space-24) ${dragging ? "border-secondary bg-secondary-soft" : "border-secondary-line bg-surface"}`}
      >
        <Upload className="size-6 text-secondary" aria-hidden="true" />
        <p className="text-sm font-semibold">Перетащи сюда файлы</p>
        <p className="text-xs text-muted">PDF, TXT и Markdown</p>
        <input
          ref={input}
          type="file"
          multiple
          accept=".pdf,.txt,.md"
          hidden
          onChange={(event) => {
            const selection = Array.from(event.currentTarget.files ?? []);
            event.currentTarget.value = "";
            void importFiles(selection);
          }}
        />
        <Button variant="outline" className="mt-(--space-6) border-secondary-line text-secondary hover:bg-secondary-soft" type="button" disabled={loading || !desktop} onClick={() => input.current?.click()}>
          <span>Выбрать файлы</span>
        </Button>
      </div>

      {ocrRequest && (
        <div
          ref={ocrPrompt}
          className="mt-(--space-6) space-y-(--space-6) rounded-8 border border-secondary-line bg-secondary-soft p-(--space-6) text-xs"
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              finishOcrConfirmation(false);
            }
          }}
        >
          <p id={`${statusId}-ocr`} className="wrap-anywhere">
            Для распознавания файла «{ocrRequest.filename}» провайдеру {ocrRequest.baseUrl}
            {" "}будут отправлены изображения страниц без текстового слоя ({ocrRequest.pageCount}).
            Модель: {ocrRequest.model}.
          </p>
          <div className="flex flex-wrap gap-(--space-6)">
            <Button type="button" variant="outline" aria-describedby={`${statusId}-ocr`} onClick={() => finishOcrConfirmation(false)}>
              Отменить
            </Button>
            <Button type="button" aria-describedby={`${statusId}-ocr`} onClick={() => finishOcrConfirmation(true)}>
              Распознать
            </Button>
          </div>
        </div>
      )}
      {files.length > 0 && (
        <ul aria-label="Добавленные файлы" className="mt-(--space-6) divide-y divide-line">
          {files.map((file) => (
            <li key={file.id} className="py-(--space-3) text-xs">
              <span className="min-w-0 break-all">{file.filename} <span className="text-muted">({file.total_chunks} фрагм.)</span></span>
            </li>
          ))}
        </ul>
      )}
      <p id={statusId} role="status" className="wrap-anywhere text-xs text-muted [&:not(:empty)]:mt-(--space-6)">
        {status || (loading ? "Загрузка…" : files.length === 0 ? "Файлов пока нет" : "")}
      </p>
      {progressValue !== undefined && <Progress value={progressValue} aria-labelledby={statusId} className="mt-(--space-3)" />}
      {legacyFiles.length > 0 && (
        <div className="mt-(--space-12) border-t border-line pt-(--space-12)">
          <h3 className="text-sm font-semibold">Ранее добавленные файлы</h3>
          <ul className="mt-(--space-6) divide-y divide-line">
            {legacyFiles.map((file) => (
              <li key={file.id} className="flex flex-wrap items-center justify-between gap-(--space-6) py-(--space-6) text-xs">
                <span className="min-w-0 wrap-anywhere">{file.name}</span>
                <Button type="button" variant="outline" disabled={loading}
                  aria-label={`Добавить ${file.name} ${courseId ? "в этот курс" : "в базу знаний"}`} onClick={() => void importLegacyFile(file.id)}>
                  {courseId ? "Добавить в курс" : "Добавить в базу знаний"}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
