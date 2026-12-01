import { expandQuery } from "./queryExpansion";
import type {
  ExpansionChat,
  LessonSearchInput,
} from "./queryExpansion";

import { searchChunks } from "./search";
import type { RagSearchDatabase, SearchChunk } from "./search";

export async function retrieveContext(
  db: RagSearchDatabase,
  chat: ExpansionChat,
  courseId: string,
  lesson: LessonSearchInput
): Promise<SearchChunk[]> {
  const sources = await db.select<{ id: number }[]>(
    `SELECT c.id
     FROM document_chunks AS c
     JOIN documents AS d ON d.id = c.document_id
     WHERE c.course_id = ? AND d.course_id = ?
     LIMIT 1`,
    [courseId, courseId]
  );

  if (sources.length === 0) {
    return [];
  }

  const terms = await expandQuery(chat, lesson);
  return searchChunks(db, courseId, terms);
}
