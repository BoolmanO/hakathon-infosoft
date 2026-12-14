import type { Flashcard } from "./types";

const lessonKey = "kerno.today.last-lesson.v1";
export const QUICK_REVIEW_LIMIT = 5;
export type TodayLesson = { courseId: string; lessonId: string };

export function parseTodayLesson(raw: string | null): TodayLesson | null {
  try {
    const data: unknown = JSON.parse(raw ?? "null");
    if (!data || typeof data !== "object") return null;
    const { courseId, lessonId } = data as Partial<TodayLesson>;
    return typeof courseId === "string" && courseId.startsWith("course-")
      && typeof lessonId === "string" && lessonId.length > 0 ? { courseId, lessonId } : null;
  } catch {
    return null;
  }
}

export function readTodayLesson(): TodayLesson | null {
  try {
    return parseTodayLesson(localStorage.getItem(lessonKey));
  } catch {
    return null;
  }
}

export function rememberTodayLesson(courseId: string, lessonId: string) {
  if (!courseId.startsWith("course-") || !lessonId) return;
  try {
    localStorage.setItem(lessonKey, JSON.stringify({ courseId, lessonId }));
  } catch {
    // No browser storage: Today can still offer an unfinished lesson.
  }
}

export function collectTodayQueue(cards: readonly Flashcard[], courseIds: ReadonlySet<string>, now: Date): Flashcard[] {
  const time = now.getTime();
  return cards.filter(({ courseId, schedule }) => courseIds.has(courseId) && Date.parse(schedule.dueAt) <= time)
    .sort((a, b) => Date.parse(a.schedule.dueAt) - Date.parse(b.schedule.dueAt)
      || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}
