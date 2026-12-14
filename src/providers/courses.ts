import { invoke, isTauri } from "@tauri-apps/api/core";
import Database from "@tauri-apps/plugin-sql";
import type { CoursePlan } from "@/lib/llm";
import type { CourseInfo } from "./types";

export type AppCourse = CourseInfo & {
  moduleCount: number;
  plan?: CoursePlan;
};

type CourseLoadIssue = Pick<CourseInfo, "id" | "title">;

type StoredCourse = {
  id: string;
  title: string;
  description: string;
  plan?: CoursePlan;
};

const COURSES_KEY = "kerno.courses.v1";
const SELECTED_KEY = "kerno.courses.selected.v1";

function getStorage(): Storage | undefined {
  try {
    return typeof window === "undefined" ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
}

function readCourses(): StoredCourse[] {
  const storage = getStorage();
  const raw = storage?.getItem(COURSES_KEY);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((item) => {
      if (typeof item !== "object" || item === null) return [];
      const { id, title, description, builtin, plan } = item as Partial<StoredCourse> & { builtin?: boolean };
      if (typeof id !== "string" || typeof title !== "string" || builtin || id === "programming-python") return [];
      return [{
        id,
        title,
        description: typeof description === "string" ? description : "",
        ...(isPlan(plan) ? { plan } : {}),
      }];
    });
  } catch {
    return [];
  }
}

function readSelectedId(): string | null {
  const storage = getStorage();
  try {
    return storage?.getItem(SELECTED_KEY) ?? null;
  } catch {
    return null;
  }
}

function isPlan(value: unknown): value is CoursePlan {
  if (typeof value !== "object" || value === null) return false;
  const plan = value as Partial<CoursePlan>;
  return typeof plan.title === "string" && typeof plan.summary === "string" && Array.isArray(plan.modules)
    && plan.modules.every((module) => module && typeof module.title === "string"
      && typeof module.description === "string" && Array.isArray(module.lessons)
      && module.lessons.every((lesson) => lesson && typeof lesson.title === "string" && typeof lesson.summary === "string"));
}

function toAppCourse(course: StoredCourse): AppCourse {
  return {
    id: course.id,
    title: course.title,
    description: course.description,
    moduleCount: course.plan?.modules.length ?? 0,
    ...(course.plan ? { plan: course.plan } : {}),
  };
}

let storedCourses: StoredCourse[] = readCourses();
let selectedId: string | null = readSelectedId();
const listeners = new Set<() => void>();

// Стабильный снапшот для useSyncExternalStore: новый массив создаётся только
// при реальном изменении списка, иначе React уходит в бесконечный рендер.
let coursesSnapshot: AppCourse[] = storedCourses.map(toAppCourse);
let courseLoadIssues: CourseLoadIssue[] = [];

function emit() {
  for (const listener of listeners) listener();
}

function persist() {
  const storage = getStorage();
  if (!storage) return;
  try {
    if (!isTauri()) storage.setItem(COURSES_KEY, JSON.stringify(storedCourses));
    if (selectedId === null) storage.removeItem(SELECTED_KEY);
    else storage.setItem(SELECTED_KEY, selectedId);
  } catch {
    // Хранилище может быть недоступно (приватный режим) — список остаётся в памяти.
  }
}

function commitCourses(next: StoredCourse[], nextSelected: string | null) {
  storedCourses = next;
  selectedId = nextSelected;
  coursesSnapshot = next.map(toAppCourse);
  persist();
  emit();
}

async function publishPlan(courseId: string, plan: CoursePlan) {
  const result = await Database.get("sqlite:kerno.db").execute(
    "UPDATE courses SET plan_json = COALESCE(plan_json, $2) WHERE id = $1",
    [courseId, JSON.stringify(plan)],
  );
  if (result.rowsAffected !== 1) throw new Error("Не удалось сохранить план курса.");
}

export async function initializeCourses(prepare: (course: AppCourse) => Promise<unknown>) {
  if (!isTauri()) return;
  const db = Database.get("sqlite:kerno.db");
  const rows = await db.select<{ id: string; title: string; goal: string | null; plan_json: string | null }[]>(
    "SELECT id, title, goal, plan_json FROM courses WHERE id LIKE 'course-%' ORDER BY created_at, id",
  );
  const publishedIds = new Set(rows.filter(({ plan_json }) => plan_json !== null).map(({ id }) => id));
  const recovered: StoredCourse[] = [];
  const issues: CourseLoadIssue[] = [];
  const unavailableIds = new Set<string>();
  const unmigrated: StoredCourse[] = [];
  for (const { id, title, goal, plan_json } of rows) {
    if (plan_json === null) continue;
    try {
      const plan: unknown = JSON.parse(plan_json);
      if (!isPlan(plan)) throw new Error("Повреждённый план курса.");
      recovered.push({ id, title, description: goal ?? plan.summary, plan });
    } catch (error) {
      console.warn("Kerno skipped an unreadable course", id, error);
      unavailableIds.add(id);
      issues.push({ id, title });
    }
  }

  for (const legacy of readCourses()) {
    if (publishedIds.has(legacy.id)) {
      if (unavailableIds.has(legacy.id)) unmigrated.push(legacy);
      continue;
    }
    try {
      if (legacy.plan) {
        await prepare(toAppCourse(legacy));
        await publishPlan(legacy.id, legacy.plan);
      }
      recovered.push(legacy);
    } catch (error) {
      console.warn("Kerno could not migrate a course", legacy.id, error);
      issues.push({ id: legacy.id, title: legacy.title });
      unmigrated.push(legacy);
    }
  }

  // Keep old browser drafts and unreadable/migration-failed backups for recovery.
  try {
    const drafts = [...recovered.filter(({ plan }) => !plan), ...unmigrated];
    if (drafts.length) getStorage()?.setItem(COURSES_KEY, JSON.stringify(drafts));
    else getStorage()?.removeItem(COURSES_KEY);
  } catch {
    // SQLite is authoritative for published plans.
  }
  courseLoadIssues = issues;
  commitCourses(recovered, recovered.some(({ id }) => id === selectedId) ? selectedId : null);
}

export function subscribeCourses(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getCourseLoadIssues(): CourseLoadIssue[] {
  return courseLoadIssues;
}

export function getCourses(): AppCourse[] {
  return coursesSnapshot;
}

export function getSelectedCourseId(): string | null {
  return selectedId;
}

export function selectCourse(courseId: string) {
  if (!storedCourses.some(({ id }) => id === courseId)) return;
  if (selectedId === courseId) return;
  selectedId = courseId;
  persist();
  emit();
}

export async function addCourse(
  title: string,
  description: string,
  plan?: CoursePlan,
  prepare?: (course: AppCourse) => Promise<void>,
): Promise<AppCourse | null> {
  const cleanTitle = title.trim();
  const cleanDescription = description.trim();
  if (!cleanTitle || !cleanDescription) return null;

  // Название не должно повторяться: сравнение без учёта регистра и пробелов по краям.
  const exists = () => storedCourses.some(
    (course) => course.title.trim().toLowerCase() === cleanTitle.toLowerCase(),
  );
  if (exists()) return null;

  const created: StoredCourse = {
    id: `course-${crypto.randomUUID()}`,
    title: cleanTitle,
    description: cleanDescription,
    ...(plan ? { plan } : {}),
  };
  if (prepare) {
    try {
      await prepare(toAppCourse(created));
      if (isTauri() && plan) await publishPlan(created.id, plan);
    } catch (error) {
      await invoke("delete_planned_course", { courseId: created.id }).catch((cleanupError) => {
        console.error("Не удалось удалить черновик курса", cleanupError);
      });
      throw error;
    }
    if (exists()) {
      await invoke("delete_planned_course", { courseId: created.id });
      return null;
    }
  }
  commitCourses([...storedCourses, created], created.id);
  return toAppCourse(created);
}

export async function removeCourse(courseId: string): Promise<void> {
  const course = storedCourses.find(({ id }) => id === courseId);
  if (!course) return;
  if (isTauri()) await invoke("delete_planned_course", { courseId });
  if (isTauri() && !course.plan) {
    const drafts = readCourses().filter((entry) => entry.id !== courseId);
    getStorage()?.setItem(COURSES_KEY, JSON.stringify(drafts));
  }
  const next = storedCourses.filter(({ id }) => id !== courseId);
  if (next.length === storedCourses.length) return;
  const nextSelected = selectedId === courseId ? null : selectedId;
  commitCourses(next, nextSelected);
}
