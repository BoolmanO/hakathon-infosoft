import assert from "node:assert/strict";
import test from "node:test";
import { parseReadingBookmark, readingBookmarkKey, textRevision } from "../../src/lib/reading-bookmark";

test("место чтения привязано к уроку и к версии текста", () => {
  const revision = textRevision("Урок A");
  const saved = { version: 1, revision, block: 5, portion: .4 };
  assert.deepEqual(parseReadingBookmark(JSON.stringify(saved), revision), saved);
  assert.notEqual(readingBookmarkKey("lesson-1"), readingBookmarkKey("lesson-2"));
  assert.equal(parseReadingBookmark(JSON.stringify(saved), textRevision("Урок B")), null);
});

test("повреждённая или неподдерживаемая закладка игнорируется", () => {
  const revision = textRevision("Урок");
  const saved = { version: 1, revision, block: 3, portion: 0 };
  for (const raw of ["{", "x".repeat(201), ...[
    { version: 2 }, { block: -1 }, { block: 1.5 }, { portion: 1 }, { portion: -.1 },
  ].map(patch => JSON.stringify({ ...saved, ...patch }))]) assert.equal(parseReadingBookmark(raw, revision), null);
});
