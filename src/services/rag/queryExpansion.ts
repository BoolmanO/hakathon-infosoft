import { z } from "zod";
export interface LessonSearchInput {
  title: string;
  objectives: string[];
}

export interface ExpansionMessage {
  role: "system" | "user";
  content: string;
}

export type ExpansionChat = (
  messages: ExpansionMessage[]
) => Promise<string>;

export function buildExpansionMessages(
  input: LessonSearchInput
): ExpansionMessage[] {
  return [
    {
      role: "system",
      content: [
        "Подбери поисковые термины для поиска в учебниках.",
        "Используй название и цели урока из сообщения пользователя. Сохраняй смысл темы, избегай общих слов и соседних тем.",
        "Верни только JSON-массив из 5–8 неповторяющихся непустых строк до 96 символов каждая.",
        "Включи подходящие термины и синонимы на русском и английском.",
        "Не добавляй Markdown или пояснения.",
      ].join(" "),
    },
    {
      role: "user",
      content: JSON.stringify(input),
    },
  ];
}
export const expansionTermsSchema = z
  .array(z.string().trim().min(1).max(96))
  .min(5)
  .max(8);

export function parseExpansionResponse(raw: string): string[] {
  const parsed: unknown = JSON.parse(raw);
  const terms = expansionTermsSchema.parse(parsed);
  const normalized = terms.map((term) => term.toLowerCase());

  if (new Set(normalized).size !== terms.length) {
    throw new Error("Поисковые термины не должны повторяться");
  }

  return terms;
}

export async function expandQuery(
  chat: ExpansionChat,
  input: LessonSearchInput
): Promise<string[]> {
  if (input.title.trim().length === 0) {
    throw new Error("Название урока не должно быть пустым");
  }

  const messages = buildExpansionMessages(input);
  const raw = await chat(messages);

  try {
    return parseExpansionResponse(raw);
  } catch (error) {
    const details = error instanceof Error
      ? error.message
      : String(error);

    const retryMessages: ExpansionMessage[] = [
      ...messages,
      {
        role: "user",
        content: [
          `Предыдущий ответ: ${JSON.stringify(raw)}`,
          `Ошибка проверки: ${details}`,
          "Исправь ответ. Верни только JSON-массив из 5–8 уникальных непустых строк.",
        ].join("\n"),
      },
    ];

    const corrected = await chat(retryMessages);
    return parseExpansionResponse(corrected);
  }
}