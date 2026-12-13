import { expandQuery } from "./queryExpansion";
import type { ExpansionChat, LessonSearchInput } from "./queryExpansion";
import { searchChunks, type RagSearchDatabase, type SearchChunk } from "./search";

const contextLimit = 6;
const stopWords = new Set([
  "как", "что", "для", "или", "при", "над", "под", "про", "это", "его", "её", "где", "когда",
  "найти", "вычислить", "понять", "узнать",
  "the", "and", "for", "how", "what", "with", "find", "calculate",
]);

function tokens(text: string): string[] {
  return text.normalize("NFC").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
}

function keywords(words: string[]): string[] {
  return [...new Set(words.filter((word) => word.length >= 3 && !stopWords.has(word)))];
}

function literalTerms(lesson: LessonSearchInput): string[] {
  const title = tokens(lesson.title);
  const titleWords = keywords(title);
  const bodyWords = keywords(lesson.objectives.flatMap(tokens));
  // Keep the real title as a phrase, in addition to the more permissive OR
  // query on individual words. A long description cannot crowd out its title.
  const phrase = title.length >= 2 && title.length <= 10 && titleWords.length >= 2 ? title.join(" ") : null;
  return [...new Set([...(phrase ? [phrase] : []), ...titleWords, ...bodyWords])].slice(0, 12);
}

function rankContext(
  literal: SearchChunk[],
  expanded: SearchChunk[],
  title: string,
): SearchChunk[] {
  const titleTokens = tokens(title);
  const titleWords = keywords(titleTokens);
  const titlePhrase = titleTokens.join(" ");
  const candidates = new Map<number, { chunk: SearchChunk; rankScore: number }>();

  function take(list: SearchChunk[], weight: number) {
    for (const [rank, chunk] of list.entries()) {
      // BM25 magnitudes from different queries are not directly comparable.
      // Combine their ranks and let the user's terms carry more weight.
      const boost = weight / (4 + rank);
      const existing = candidates.get(chunk.id);
      if (existing) existing.rankScore += boost;
      else candidates.set(chunk.id, { chunk, rankScore: boost });
    }
  }

  take(literal, 1.4);
  take(expanded, 1);

  return [...candidates.values()].map(({ chunk, rankScore }) => {
    const words = tokens(chunk.content);
    const wordSet = new Set(words);
    const overlap = titleWords.length ? titleWords.filter((word) => wordSet.has(word)).length / titleWords.length : 0;
    const exact = titleWords.length >= 2 && titleTokens.length <= 10
      && ` ${words.join(" ")} `.includes(` ${titlePhrase} `);
    return { chunk, rankScore: rankScore + overlap * .16 + (exact ? .2 : 0) };
  }).sort((a, b) => b.rankScore - a.rankScore || a.chunk.id - b.chunk.id)
    .slice(0, contextLimit)
    .map(({ chunk }) => chunk);
}

export async function retrieveContext(
  db: RagSearchDatabase,
  chat: ExpansionChat,
  courseId: string,
  lesson: LessonSearchInput,
): Promise<SearchChunk[]> {
  const sources = await db.select<{ id: number }[]>(
    `SELECT c.id
       FROM document_chunks AS c
       JOIN course_documents AS cd ON cd.document_id = c.document_id
      WHERE cd.course_id = ?
      LIMIT 1`,
    [courseId],
  );
  if (sources.length === 0) return [];

  const localSearch = searchChunks(db, courseId, literalTerms(lesson));
  const suggestedSearch = expandQuery(chat, lesson)
    .then((terms) => searchChunks(db, courseId, terms.filter((term) => tokens(term).length > 0)))
    .catch((): SearchChunk[] => []); // An optional branch must not erase valid local matches.

  const [literal, expanded] = await Promise.all([localSearch, suggestedSearch]);
  return rankContext(literal, expanded, lesson.title);
}
