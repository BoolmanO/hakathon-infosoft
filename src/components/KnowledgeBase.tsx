import FileText from "lucide-react/icons/file-text";
import FolderOpen from "lucide-react/icons/folder-open";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { listKnowledgeFiles, saveKnowledgeFiles, type KnowledgeFile } from "@/lib/knowledge-files";

export function KnowledgeBase({ compact = false }: { compact?: boolean }) {
  const titleId = useId();
  const input = useRef<HTMLInputElement>(null);
  const saving = useRef(false);
  const [files, setFiles] = useState<KnowledgeFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [dragging, setDragging] = useState(false);
  const [status, setStatus] = useState("");

  useEffect(() => {
    let mounted = true;
    listKnowledgeFiles()
      .then((files) => {
        if (mounted) setFiles(files);
      })
      .catch(() => {
        if (mounted) setStatus("Не удалось прочитать список файлов.");
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => { mounted = false; };
  }, []);

  async function importFiles(selection: File[]) {
    if (selection.length === 0 || saving.current) return;
    saving.current = true;
    setLoading(true);
    setStatus("");
    try {
      await saveKnowledgeFiles(selection);
      setFiles(await listKnowledgeFiles());
      setStatus(`Добавлено файлов: ${selection.length}`);
    } catch {
      setStatus("Не удалось добавить файлы.");
    } finally {
      saving.current = false;
      setLoading(false);
    }
  }

  return (
    <section aria-labelledby={titleId} className="min-w-0">
      <h2 id={titleId} className={compact ? "mb-1.5 text-xs font-semibold text-library" : "sr-only"}>
        База знаний
      </h2>

      <div
        className={`rounded-md border border-dashed bg-library-soft px-2 py-1.5 ${dragging ? "border-library" : "border-library-line"}`}
        onDragOver={(event) => {
          if (!event.dataTransfer.types.includes("Files")) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = loading ? "none" : "copy";
          setDragging(!loading);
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
        <p className="mb-1 text-xs text-library">Перетащи файлы сюда</p>
        <input
          ref={input}
          type="file"
          multiple
          hidden
          onChange={(event) => {
            const selection = Array.from(event.currentTarget.files ?? []);
            event.currentTarget.value = "";
            void importFiles(selection);
          }}
        />
        <Button variant="outline" className="min-h-7 border-library-line px-2 py-1 text-xs text-library hover:bg-library-soft" type="button" disabled={loading} onClick={() => input.current?.click()}>
          <FolderOpen aria-hidden="true" />
          <span>Выбрать файлы</span>
        </Button>
      </div>

      {files.length > 0 && (
        <ul aria-label="Добавленные файлы" className={`mt-2 divide-y divide-line ${compact ? "max-h-24 overflow-y-auto" : ""}`}>
          {files.map((file) => (
            <li key={file.id} className="flex items-center gap-2 py-1 text-xs">
              <FileText aria-hidden="true" className="size-4 shrink-0 text-library" />
              <span className="min-w-0 break-all">{file.name}</span>
            </li>
          ))}
        </ul>
      )}
      <p role="status" className="text-xs text-muted [&:not(:empty)]:mt-2">
        {loading ? "Загрузка…" : status || (files.length === 0 ? "Файлов пока нет" : "")}
      </p>
    </section>
  );
}
