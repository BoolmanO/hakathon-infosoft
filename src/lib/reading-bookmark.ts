export type Bookmark = {
  version: 1;
  revision: string;
  block: number;
  portion: number;
};

export function readingBookmarkKey(lessonId: string): string {
  return `kerno.reading-position.v1:${lessonId}`;
}

export function textRevision(text: string): string {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  return `${text.length}:${(hash >>> 0).toString(36)}`;
}

export function parseReadingBookmark(raw: string | null, revision: string): Bookmark | null {
  if (!raw || raw.length > 200) return null;
  try {
    const value = JSON.parse(raw) as Partial<Bookmark> | null;
    if (value?.version !== 1 || value.revision !== revision
      || typeof value.block !== "number" || !Number.isSafeInteger(value.block) || value.block < 0
      || typeof value.portion !== "number" || !Number.isFinite(value.portion)
      || value.portion < 0 || value.portion >= 1) return null;
    return { version: 1, revision, block: value.block, portion: value.portion };
  } catch {
    return null;
  }
}
