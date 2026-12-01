import type { LessonSourceProvider } from "../../lib/lesson-methodist";
import type { ExpansionChat } from "./queryExpansion";
import type { RagSearchDatabase } from "./search";
import { retrieveContext } from "./retrieveContext";

export function createLessonSourceProvider(db: RagSearchDatabase, chat: ExpansionChat): LessonSourceProvider {
  return async ({ courseId, moduleTitle, topic }) => {
    const chunks = await retrieveContext(db, chat, courseId, {
      title: topic.title,
      objectives: [moduleTitle, topic.summary].filter(Boolean),
    });
    return chunks.map((chunk) => ({
      id: String(chunk.id),
      filename: chunk.filename,
      text: chunk.content,
      ...(chunk.page_number === null ? {} : { page: chunk.page_number }),
    }));
  };
}
