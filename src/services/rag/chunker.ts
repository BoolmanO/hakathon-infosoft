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
      let boundary = end;

      while (boundary > start + 200 && !/\s/.test(text[boundary])) {
        boundary--;
      }

      if (boundary > start + 200) {
        end = boundary;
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
