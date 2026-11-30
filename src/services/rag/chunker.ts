export function chunkText(text: string): string[] {
  if (text.trim().length === 0) {
    return [];
  }

  if (text.length <= 1200) {
    return [text];
  }

  const chunks: string[] = [];
  let start = 0;

  while (start < text.length) {
    let end = Math.min(start + 1200, text.length);

    if (end < text.length) {
  const paragraphBoundary = Math.max(
    text.lastIndexOf("\n\n", end),
    text.lastIndexOf("\r\n\r\n", end)
  );

  let headingBoundary = -1;

const windowText = text.slice(start, end);

for (const match of windowText.matchAll(/\n#{1,6}[ \t]/g)) {
  headingBoundary = start + match.index + 1;
}

const preferredBoundary = Math.max(
  paragraphBoundary,
  headingBoundary
);

  if (preferredBoundary > start + 200) {
    end = preferredBoundary;
  } else {
    let boundary = end;

    while (boundary > start + 200 && !/\s/.test(text[boundary])) {
      boundary--;
    }

    if (boundary > start + 200) {
      end = boundary;
    }
  }
}
    const fragment = text.slice(start, end);
    chunks.push(fragment);

    if (end === text.length) {
      break;
    }

    start = end - 200;
  }

  return chunks;
}
