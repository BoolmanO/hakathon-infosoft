import type { LessonCitation } from "../../providers/types";
import type { RagSearchDatabase } from "./search";

export async function readCitationExcerpt(db: RagSearchDatabase, courseId: string, citation: LessonCitation): Promise<string | null> {
  const id = Number(citation.id);
  if (!/^[1-9]\d*$/.test(citation.id) || !Number.isSafeInteger(id)) return null;

  // A stale citation must not resolve to a different source, even if the
  // filename was reused, or to a fragment outside the current course.
  const [row] = await db.select<{ content: string }[]>(
    `SELECT c.content
       FROM document_chunks AS c
       JOIN documents AS d ON d.id = c.document_id
       JOIN course_documents AS cd ON cd.document_id = d.id
      WHERE cd.course_id = ?
        AND c.id = ?
        AND d.filename = ?
        AND c.page_number IS ?
      LIMIT 1`,
    [courseId, id, citation.filename, citation.page ?? null],
  );
  return row?.content ?? null;
}
