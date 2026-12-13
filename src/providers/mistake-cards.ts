import type { CardSource } from "./types";

export type MistakeSource = Extract<CardSource, "QUIZ_MISTAKE" | "EXAM_MISTAKE">;

export function mistakeCardId(source: MistakeSource, assessmentId: string, questionId: string): string {
  return `${source}:${assessmentId}:${questionId}`;
}
