import { invoke, isTauri } from "@tauri-apps/api/core";
import { generateLesson, generateModuleExam, type LessonSourceProvider, type LessonStage } from "@/lib/lesson-methodist";
import type { CoursePlan } from "@/lib/llm";
import type { CourseCatalog } from "./mock/learning";
import type { CourseInfo, LessonMaterial, Question } from "./types";

type LessonListener = (stage: LessonStage) => void;
type LessonJob = {
  stage: LessonStage;
  listeners: Set<LessonListener>;
  result: Promise<LessonMaterial>;
};
const pendingLessons = new Map<string, LessonJob>();
const pendingExams = new Map<string, Promise<Question[]>>();

export function createPlannedLessons(course: CourseInfo, plan?: CoursePlan, getSources?: LessonSourceProvider): {
  catalog: CourseCatalog;
  prepareLesson: (lessonId: string, listener?: LessonListener) => Promise<void>;
  prepareExam: (moduleId: string, variant: number, previousPrompts: string[]) => Promise<void>;
} {
  const materials = new Map<string, LessonMaterial>();
  const exams = new Map<string, Question[]>();
  const modules = (plan?.modules ?? []).map((module, moduleIndex) => {
    const id = `${course.id}:module:${moduleIndex + 1}`;
    return {
      id, title: module.title, description: module.description,
      exam: module.lessons.length ? { id: `${id}:exam`, passingPercent: 70 } : undefined,
      lessons: module.lessons.map((topic, lessonIndex) => ({
        ...topic,
        id: `${course.id}:lesson:${moduleIndex + 1}:${lessonIndex + 1}`,
      })),
    };
  });
  const catalog = {
    course, modules,
    getMaterial: (id: string) => materials.get(id),
    getExamQuestions: (moduleId: string, variant: number) => exams.get(`${moduleId}:${variant}`),
  };
  const topics = new Map(modules.flatMap((module) => module.lessons.map((topic, index) => [topic.id, {
    course,
    courseSummary: plan?.summary ?? course.description,
    module: { title: module.title, description: module.description },
    topic,
    previousTopic: module.lessons[index - 1]?.title,
    nextTopic: module.lessons[index + 1]?.title,
  }] as const)));

  function readStoredLesson(lessonId: string): Promise<LessonMaterial | null> {
    return invoke("load_lesson_material", { courseId: course.id, lessonId });
  }

  async function prepareLesson(lessonId: string, listener?: LessonListener): Promise<void> {
    if (materials.has(lessonId)) return;
    const context = topics.get(lessonId);
    if (!context) throw new Error("Урок не найден.");
    if (!isTauri()) throw new Error("Подготовка уроков доступна в десктопном приложении Kerno.");

    const load = async (update: LessonListener): Promise<LessonMaterial> => {
      const ids = { courseId: course.id, lessonId };
      const cached = await readStoredLesson(lessonId);
      if (cached) return cached;
      const material = await generateLesson(context, getSources, update);
      update("saving");
      return invoke<LessonMaterial>("save_lesson_material", { ...ids, material });
    };

    let job = pendingLessons.get(lessonId);
    if (!job) {
      const listeners = new Set<LessonListener>();
      const current: LessonJob = {
        stage: "cache",
        listeners,
        result: load((stage) => {
          current.stage = stage;
          for (const notify of listeners) notify(stage);
        }).finally(() => pendingLessons.delete(lessonId)),
      };
      pendingLessons.set(lessonId, current);
      job = current;
    }
    if (listener) {
      job.listeners.add(listener);
      listener(job.stage);
    }
    try {
      const material = await job.result;
      // Early cached lessons do not record whether their theses appear in the mini-quiz.
      const theses = material.theses?.filter(({ keyPointMd }) => keyPointMd).slice(0, 3) ?? [];
      materials.set(lessonId, { ...material, theses });
    } finally {
      if (listener) job.listeners.delete(listener);
    }
  }

  async function prepareExam(moduleId: string, variant: number, previousPrompts: string[]): Promise<void> {
    const key = `${moduleId}:${variant}`;
    if (exams.has(key)) return;
    const module = modules.find(({ id }) => id === moduleId);
    if (!module?.exam) throw new Error("Контрольная недоступна для этого модуля.");
    if (!isTauri()) throw new Error("Подготовка контрольной доступна в десктопном приложении Kerno.");

    const load = async (): Promise<Question[]> => {
      const params = { courseId: course.id, moduleId, variant };
      const cached = await invoke<Question[] | null>("load_exam_variant", params);
      if (cached) return cached;

      const lessonLength = Math.min(6000, Math.floor(30000 / module.lessons.length));
      const lessons = await Promise.all(module.lessons.map(async (topic) => {
        const material = materials.get(topic.id) ?? await readStoredLesson(topic.id);
        if (!material) throw new Error(`Открой урок «${topic.title}», чтобы загрузить материал для контрольной.`);
        return { ...topic, objectives: material.objectives, contentMd: material.contentMd.slice(0, lessonLength) };
      }));
      const questions = await generateModuleExam({ courseTitle: course.title, moduleTitle: module.title, lessons, previousPrompts }, variant);
      return invoke<Question[]>("save_exam_variant", { ...params, questions });
    };

    let work = pendingExams.get(key);
    if (!work) {
      work = load().finally(() => pendingExams.delete(key));
      pendingExams.set(key, work);
    }
    exams.set(key, await work);
  }

  return { catalog, prepareLesson, prepareExam };
}
