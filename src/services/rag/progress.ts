export interface ImportProgress {
  stage: "parsing" | "recognizing" | "saving" | "done";
  completed: number;
  total: number;
}

export type OnImportProgress = (
  progress: ImportProgress
) => void;
