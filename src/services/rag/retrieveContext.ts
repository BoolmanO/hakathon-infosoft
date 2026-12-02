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
     JOIN course_documents AS cd ON cd.document_id = c.document_id
     WHERE cd.course_id = ?
     LIMIT 1`,
    [courseId]
  );

  if (sources.length === 0) {
    return [];
  }

  let expanded: string[];
  try {
    expanded = await expandQuery(chat, lesson);
  } catch {
    // Literature remains available when the fast model cannot expand the query.
    expanded = [];
  }

  if (expanded.length > 0) {
    const matches = await searchChunks(db, courseId, expanded);
    if (matches.length > 0) return matches;
  }

  const words = [lesson.title, ...lesson.objectives].join(" ").toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? [];
  return searchChunks(db, courseId, [...new Set(words)].slice(0, 12));
}
