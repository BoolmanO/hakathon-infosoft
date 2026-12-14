/** A file picker entry or a lazy desktop drop. Keep it so only failed files can be retried. */
export interface ImportFile {
  name: string;
  read: () => Promise<Uint8Array>;
}

export type ImportResult =
  | { file: ImportFile; ok: true }
  | { file: ImportFile; ok: false; message: string };

export function fileImportSource(file: File): ImportFile {
  return { name: file.name, read: async () => new Uint8Array(await file.arrayBuffer()) };
}

function fileError(error: unknown): string {
  if (error instanceof Error) {
    if (error.name === "InvalidPDFException") return "Повреждённый или нечитаемый PDF.";
    if (error.name === "PasswordException") return "PDF защищён паролем. Добавь копию без пароля.";
    if (error.name === "NotReadableError" || error.name === "NotFoundError") {
      return "Не удалось прочитать файл. Если он переехал, выбери его заново.";
    }
    return error.message.trim() || "Не удалось добавить файл.";
  }
  return typeof error === "string" && error.trim() ? error : "Не удалось добавить файл.";
}

/** Individual writes are atomic. Run sequentially to keep status and OCR consent tied to one file. */
export async function importBatch(
  files: readonly ImportFile[],
  importOne: (file: ImportFile, index: number) => Promise<void>,
): Promise<ImportResult[]> {
  const results: ImportResult[] = [];
  for (const [index, file] of files.entries()) {
    try {
      await importOne(file, index);
      results.push({ file, ok: true });
    } catch (error) {
      results.push({ file, ok: false, message: fileError(error) });
    }
  }
  return results;
}

export function updateImportResults(previous: readonly ImportResult[], retried: readonly ImportResult[]): ImportResult[] {
  const updates = new Map(retried.map((result) => [result.file, result]));
  return previous.map((result) => updates.get(result.file) ?? result);
}
