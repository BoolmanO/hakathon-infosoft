import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { parseReadingBookmark, readingBookmarkKey, textRevision, type Bookmark } from "@/lib/reading-bookmark";

function readingBlocks(prose: HTMLElement | null): HTMLElement[] {
  const markdown = prose?.querySelector<HTMLElement>(".markdown");
  if (!markdown) return [];
  const children = [...markdown.children].filter((child): child is HTMLElement => child instanceof HTMLElement);
  return children.length ? children : [markdown];
}

const guide = () => Math.min(80, Math.round(window.innerHeight * .2));

export function useReadingBookmark(lessonId: string, text: string, prose: RefObject<HTMLElement | null>) {
  const key = readingBookmarkKey(lessonId);
  const revision = useMemo(() => textRevision(text), [text]);
  const [bookmark, setBookmark] = useState<Bookmark | null>(null);
  const pending = useRef<Bookmark | undefined>(undefined);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    try { setBookmark(parseReadingBookmark(localStorage.getItem(key), revision)); }
    catch { setBookmark(null); }

    let frame = 0;
    function flush() {
      window.clearTimeout(timer.current);
      timer.current = undefined;
      if (!pending.current) return;
      try { localStorage.setItem(key, JSON.stringify(pending.current)); }
      catch { /* Reading also works when local storage is unavailable. */ }
      pending.current = undefined;
    }

    function capture() {
      const blocks = readingBlocks(prose.current);
      if (!blocks.length) return;
      const line = guide();
      // Leave existing bookmarks intact while the reader is at the top or in the quiz.
      if (blocks[0].getBoundingClientRect().top + 36 > line
        || blocks[blocks.length - 1].getBoundingClientRect().bottom <= line) return;
      const block = blocks.findIndex((element) => element.getBoundingClientRect().bottom > line);
      if (block === -1) return;
      const rect = blocks[block].getBoundingClientRect();
      if (!rect.height) return;
      pending.current = { version: 1, revision, block, portion: Math.max(0, Math.min(.999, (line - rect.top) / rect.height)) };
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(flush, 180);
    }

    function track() {
      if (frame) return;
      frame = requestAnimationFrame(() => { frame = 0; capture(); });
    }

    window.addEventListener("scroll", track, { passive: true });
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("scroll", track);
      window.removeEventListener("pagehide", flush);
      cancelAnimationFrame(frame);
      flush();
    };
  }, [key, revision, prose]);

  function resume() {
    if (!bookmark || bookmark.revision !== revision) return;
    const element = readingBlocks(prose.current)[bookmark.block];
    if (!element) return;
    if (!element.hasAttribute("tabindex")) element.tabIndex = -1;
    element.focus({ preventScroll: true });
    const rect = element.getBoundingClientRect();
    window.scrollTo({ top: window.scrollY + rect.top + rect.height * bookmark.portion - guide(), behavior: "instant" });
  }

  function reset() {
    window.clearTimeout(timer.current);
    timer.current = undefined;
    pending.current = undefined;
    setBookmark(null);
    try { localStorage.removeItem(key); } catch { /* Already cleared in this view. */ }
  }

  return { hasBookmark: Boolean(bookmark && bookmark.revision === revision), resume, reset };
}
