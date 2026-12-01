export interface ImportProgress {
  stage: "parsing" | "saving" | "done";
  completed: number;
  total: number;
}

export type OnImportProgress = (
  progress: ImportProgress
) => void;
