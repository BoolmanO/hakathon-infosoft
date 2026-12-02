import FileText from "lucide-react/icons/file-text";
import FolderOpen from "lucide-react/icons/folder-open";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { isTauri } from "@tauri-apps/api/core";
import { importKnowledgeFiles, listDocuments, subscribeDocumentsChanged, type KnowledgeDocument } from "@/lib/rag-runtime";
import { listKnowledgeFiles, loadKnowledgeFile, type KnowledgeFile } from "@/lib/knowledge-files";

export function KnowledgeBase({ courseId, compact = false }: { courseId: string; compact?: boolean }) {
  const titleId = useId();
  const statusId = useId();
  const input = useRef<HTMLInputElement>(null);
  const saving = useRef(false);
  const active = useRef(true);
  const [files, setFiles] = useState<KnowledgeDocument[]>([]);
  const [legacyFiles, setLegacyFiles] = useState<KnowledgeFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [dragging, setDragging] = useState(false);
  const [status, setStatus] = useState("");
  const [progressValue, setProgressValue] = useState<number>();
  const desktop = isTauri();

  useEffect(() => {
    let mounted = true;
    active.current = true;
    if (!desktop) {
      setLoading(false);
      setStatus("Импорт учебников доступен в приложении Kerno.");
      return;
    }
    listDocuments(courseId)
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
      listDocuments(courseId).then(
        (files) => { if (mounted) setFiles(files); },
        () => undefined,
      );
    });
    if (!compact) {
      void listKnowledgeFiles().then((files) => {
        if (mounted) setLegacyFiles(files);
      }).catch(() => {
        if (mounted) setStatus("Не удалось прочитать ранее добавленные файлы.");
      });
    }
    return () => { mounted = false; active.current = false; unsubscribe(); };
  }, [compact, courseId, desktop]);

  async function importFiles(selection: File[]) {
    if (!desktop || selection.length === 0 || saving.current) return;
    saving.current = true;
    setLoading(true);
    setStatus("");
    try {
      await importKnowledgeFiles(courseId, selection, (progress, file, index) => {
        if (!active.current) return;
        const stage = progress.stage === "parsing" ? "Чтение" : progress.stage === "saving" ? "Сохранение" : "Готово";
        setStatus(`${index + 1}/${selection.length} · ${file.name} · ${stage} ${progress.completed}/${progress.total}`);
        setProgressValue(100 * progress.completed / progress.total);
      });
      if (active.current) setStatus(`Добавлено файлов: ${selection.length}.`);
    } catch (error) {
      if (active.current) setStatus(error instanceof Error ? error.message : "Не удалось добавить файлы.");
    } finally {
      try {
        const documents = await listDocuments(courseId);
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
  }

  async function importLegacyFile(id: number) {
    try {
      const file = await loadKnowledgeFile(id);
      if (active.current) await importFiles([file]);
    } catch (error) {
      if (active.current) setStatus(error instanceof Error ? error.message : "Не удалось прочитать файл.");
    }
  }

  return (
    <section aria-labelledby={titleId} className="min-w-0">
      <h2 id={titleId} className={compact ? "mb-1.5 text-xs font-semibold text-secondary" : "sr-only"}>
        {compact ? <a href="#/knowledge" className="hover:underline focus-visible:underline">База знаний</a> : "База знаний"}
      </h2>

      <div
        className={`rounded-md border border-dashed bg-secondary-soft px-2 py-1.5 ${dragging ? "border-secondary" : "border-secondary-line"}`}
        onDragOver={(event) => {
          if (!event.dataTransfer.types.includes("Files")) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = loading || !desktop ? "none" : "copy";
          setDragging(!loading && desktop);
        }}
        onDragLeave={(event) => {
          if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) {
            setDragging(false);
          }
        }}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          if (!loading) void importFiles(Array.from(event.dataTransfer.files));
        }}
      >
        <p className="mb-1 text-xs text-secondary">Перетащи файлы сюда</p>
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
        <Button variant="outline" className="min-h-7 border-secondary-line px-2 py-1 text-xs text-secondary hover:bg-secondary-soft" type="button" disabled={loading || !desktop} onClick={() => input.current?.click()}>
          <FolderOpen aria-hidden="true" />
          <span>Выбрать файлы</span>
        </Button>
      </div>

      {files.length > 0 && (
        <ul aria-label="Добавленные файлы" className={`mt-2 divide-y divide-line ${compact ? "max-h-24 overflow-y-auto" : ""}`}>
          {files.map((file) => (
            <li key={file.id} className="flex items-center gap-2 py-1 text-xs">
              <FileText aria-hidden="true" className="size-4 shrink-0 text-secondary" />
              <span className="min-w-0 break-all">{file.filename} <span className="text-muted">({file.total_chunks} фрагм.)</span></span>
            </li>
          ))}
        </ul>
      )}
      <p id={statusId} role="status" className="wrap-anywhere text-xs text-muted [&:not(:empty)]:mt-2">
        {status || (loading ? "Загрузка…" : files.length === 0 ? "Файлов пока нет" : "")}
      </p>
      {progressValue !== undefined && <Progress value={progressValue} aria-labelledby={statusId} className="mt-1" />}
      {!compact && legacyFiles.length > 0 && (
        <div className="mt-4 border-t border-line pt-3">
          <h3 className="text-sm font-semibold">Ранее добавленные файлы</h3>
          <ul className="mt-2 divide-y divide-line">
            {legacyFiles.map((file) => (
              <li key={file.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5 text-xs">
                <span className="min-w-0 wrap-anywhere">{file.name}</span>
                <Button type="button" variant="outline" disabled={loading}
                  aria-label={`Добавить ${file.name} в этот курс`} onClick={() => void importLegacyFile(file.id)}>
                  Добавить в курс
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
