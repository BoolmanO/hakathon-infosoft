import { invoke, isTauri } from "@tauri-apps/api/core";

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

/**
 * Запрос к OpenAI-совместимому провайдеру.
 *
 * Сам HTTP-запрос делает Rust (команда `llm_chat`): CSP приложения запрещает
 * фронтенду внешние запросы, а ключ хранится в SQLite и не попадает в JS.
 */
export async function chat(messages: ChatMessage[]): Promise<string> {
  // В обычном браузере (без окна Tauri) IPC недоступен — говорим об этом прямо.
  if (!isTauri()) {
    throw new Error("Генерация курса работает только в приложении Kerno, не в браузере.");
  }
  const reply = await invoke<{ content: string }>("llm_chat", { messages });
  return reply.content;
}

/** Проверка доступности провайдера перед длинным сценарием. */
export async function pingProvider(): Promise<void> {
  await chat([{ role: "user", content: "Ответь одним словом: готов" }]);
}

const CLARIFY_SYSTEM = [
  "Ты методист, который собирает учебные курсы.",
  "По названию и описанию курса задай 3 коротких уточняющих вопроса,",
  "которые помогут подобрать модули и уроки.",
  "Отвечай строго в формате JSON: {\"questions\": [\"...\", \"...\", \"...\"]}.",
  "Только русский язык, без markdown и пояснений.",
].join(" ");

const PLAN_SYSTEM = [
  "Ты методист, который проектирует учебный курс.",
  "Собери план курса по названию, описанию и ответам на уточняющие вопросы.",
  "Отвечай строго в формате JSON без markdown:",
  "{\"title\": string, \"summary\": string,",
  "\"modules\": [{\"title\": string, \"description\": string,",
  "\"lessons\": [{\"title\": string, \"summary\": string}]}]}",
  "Требования: 2–4 модуля, в каждом 2–4 урока, короткие точные формулировки.",
  "Только русский язык.",
].join(" ");

function readJson(raw: string): unknown {
  const trimmed = raw.trim();
  const withoutFence = trimmed
    .replace(/^```(?:json)?/i, "")
    .replace(/```$/, "")
    .trim();
  return JSON.parse(withoutFence);
}

function str(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export type CourseQuestion = { id: string; text: string };

/** Три уточняющих вопроса по введённым названию и описанию. */
export async function clarifyCourse(title: string, description: string): Promise<CourseQuestion[]> {
  const raw = await chat([
    { role: "system", content: CLARIFY_SYSTEM },
    { role: "user", content: `Название: ${title}\nОписание (чему посвящён): ${description}` },
  ]);

  const parsed = readJson(raw) as { questions?: unknown };
  const list = Array.isArray(parsed.questions) ? parsed.questions : [];
  const questions = list
    .map((item) => str(item))
    .filter((text) => text.length > 0)
    .slice(0, 3)
    .map((text, index) => ({ id: `q${index + 1}`, text }));

  if (questions.length === 0) throw new Error("Провайдер не вернул уточняющие вопросы.");
  return questions;
}

export type PlannedLesson = { title: string; summary: string };
export type PlannedModule = { title: string; description: string; lessons: PlannedLesson[] };
export type CoursePlan = { title: string; summary: string; modules: PlannedModule[] };

/** Итоговый план курса по ответам пользователя. */
export async function planCourse(
  title: string,
  description: string,
  answers: Array<{ question: string; answer: string }>,
): Promise<CoursePlan> {
  const answerBlock = answers
    .filter(({ answer }) => answer.trim())
    .map(({ question, answer }) => `- ${question}\n  Ответ: ${answer.trim()}`)
    .join("\n");

  const raw = await chat([
    { role: "system", content: PLAN_SYSTEM },
    {
      role: "user",
      content: [
        `Название: ${title}`,
        `Описание (чему посвящён): ${description}`,
        answerBlock ? `Уточнения:\n${answerBlock}` : "Уточнений нет.",
      ].join("\n"),
    },
  ]);

  const parsed = readJson(raw) as {
    title?: unknown;
    summary?: unknown;
    modules?: unknown;
  };

  const modules: PlannedModule[] = (Array.isArray(parsed.modules) ? parsed.modules : [])
    .map((item) => {
      const module = item as { title?: unknown; description?: unknown; lessons?: unknown };
      const lessons: PlannedLesson[] = (Array.isArray(module.lessons) ? module.lessons : [])
        .map((lesson) => {
          const entry = lesson as { title?: unknown; summary?: unknown };
          return { title: str(entry.title), summary: str(entry.summary) };
        })
        .filter((lesson) => lesson.title.length > 0);
      return {
        title: str(module.title),
        description: str(module.description),
        lessons,
      };
    })
    .filter((module) => module.title.length > 0);

  if (modules.length === 0) throw new Error("Провайдер не вернул модули курса.");

  return {
    title: str(parsed.title) || title,
    summary: str(parsed.summary) || description,
    modules,
  };
}