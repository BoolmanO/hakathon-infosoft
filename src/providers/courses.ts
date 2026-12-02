import { invoke, isTauri } from "@tauri-apps/api/core";
import type { CoursePlan } from "@/lib/llm";
import { programmingCourse, programmingModules } from "./mock/programming";
import type { CourseInfo } from "./types";

export type AppCourse = CourseInfo & {
  builtin: boolean;
  moduleCount: number;
  plan?: CoursePlan;
};

type StoredCourse = {
  id: string;
  title: string;
  description: string;
  builtin: boolean;
  plan?: CoursePlan;
};

const COURSES_KEY = "kerno.courses.v1";
const SELECTED_KEY = "kerno.courses.selected.v1";

function builtinSeed(): StoredCourse[] {
  return [{
    id: programmingCourse.id,
    title: programmingCourse.title,
    description: programmingCourse.description,
    builtin: true,
  }];
}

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
  if (!raw) return builtinSeed();
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return builtinSeed();
    return parsed.flatMap((item) => {
      if (typeof item !== "object" || item === null) return [];
      const { id, title, description, builtin, plan } = item as Partial<StoredCourse>;
      if (typeof id !== "string" || typeof title !== "string") return [];
      return [{
        id,
        title,
        description: typeof description === "string" ? description : "",
        builtin: builtin === true,
        ...(isPlan(plan) ? { plan } : {}),
      }];
    });
  } catch {
    return builtinSeed();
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
  return typeof plan.title === "string" && Array.isArray(plan.modules);
}

function toAppCourse(course: StoredCourse): AppCourse {
  const plannedModules = course.plan?.modules.length ?? 0;
  return {
    id: course.id,
    title: course.title,
    description: course.description,
    builtin: course.builtin,
    moduleCount: course.id === programmingCourse.id ? programmingModules.length : plannedModules,
    ...(course.plan ? { plan: course.plan } : {}),
  };
}

let storedCourses: StoredCourse[] = readCourses();
let selectedId: string | null = readSelectedId();
const listeners = new Set<() => void>();

// Стабильный снапшот для useSyncExternalStore: новый массив создаётся только
// при реальном изменении списка, иначе React уходит в бесконечный рендер.
let coursesSnapshot: AppCourse[] = storedCourses.map(toAppCourse);

function emit() {
  for (const listener of listeners) listener();
}

function persist() {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(COURSES_KEY, JSON.stringify(storedCourses));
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

export function subscribeCourses(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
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
    builtin: false,
    ...(plan ? { plan } : {}),
  };
  if (prepare) {
    try {
      await prepare(toAppCourse(created));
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
  if (!course || course.builtin) return;
  if (isTauri()) await invoke("delete_planned_course", { courseId });
  const next = storedCourses.filter(({ id }) => id !== courseId);
  if (next.length === storedCourses.length) return;
  const nextSelected = selectedId === courseId ? null : selectedId;
  commitCourses(next, nextSelected);
}
