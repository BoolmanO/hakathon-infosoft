import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Markdown } from "../../src/components/Markdown";
import { parseLessonDiagram } from "../../src/lib/lesson-diagram";

const fixture = readFileSync(new URL("../../fixtures/lesson-diagram.md", import.meta.url), "utf8");
const fence = "```";
const valid = {
  version: 1, title: "Наклон", description: "Линия растёт слева направо.",
  elements: [{ type: "arrow", from: [40, 100], to: [175, 100], tone: "primary" }],
};

test("урок выводит иллюстрацию из Markdown рядом с текстом и оставляет обычный код кодом", () => {
  const ordinary = [fence + "js", "const value = 2;", fence].join("\n");
  const html = renderToStaticMarkup(createElement(Markdown, { lesson: true, children: fixture + "\n\n" + ordinary }));
  assert.match(html, /<figure class="lesson-diagram">/);
  assert.match(html, /<svg viewBox="0 0 640 360" role="img"/);
  assert.match(html, /<desc[^>]*>Парабола/);
  assert.match(html, /<pre[^>]*><code class="hljs language-js"/);
  assert.doesNotMatch(html, /language-kerno-diagram/);
});

test("невалидные или слишком большие схемы не скрывают материал урока", () => {
  for (const source of ["{oops}", " ".repeat(16_001), JSON.stringify({ ...valid, elements: Array(41).fill(valid.elements[0]) })]) {
    assert.equal(parseLessonDiagram(source), null);
  }
  const html = renderToStaticMarkup(createElement(Markdown, {
    lesson: true, children: ["Теория", fence + "kerno-diagram", "{oops}", fence, "Следующий раздел"].join("\n\n"),
  }));
  assert.match(html, /Теория/);
  assert.match(html, /Следующий раздел/);
  assert.doesNotMatch(html, /<svg|oops/);
});

test("источник иллюстрации не может задавать произвольные элементы, стили или координаты", () => {
  const unknown = [
    { type: "image", href: "https://example.invalid", tone: "ink" },
    { ...valid.elements[0], tone: "url(#custom)" },
    { ...valid.elements[0], style: "display:none" },
    { ...valid.elements[0], to: [900, 0] },
    { ...valid.elements[0], to: [40, 100] },
    { type: "circle", cx: 5, cy: 5, radius: 25, tone: "ink" },
  ];
  for (const element of unknown) assert.equal(parseLessonDiagram(JSON.stringify({ ...valid, elements: [element] })), null);
  const title = "<script>не исполняется</script>";
  const html = renderToStaticMarkup(createElement(Markdown, { lesson: true, children:
    [fence + "kerno-diagram", JSON.stringify({ ...valid, title }), fence].join("\n"),
  }));
  assert.match(html, /&lt;script&gt;/);
  assert.doesNotMatch(html, /<script/);
});

test("методист запрашивает безопасную схему, и она остаётся в тексте сохранённого урока", async () => {
  const { generateLesson } = await import("../../src/lib/lesson-methodist");
  const descriptors = ["window", "isTauri"].map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)] as const);
  let calls = 0;
  Object.defineProperty(globalThis, "isTauri", { value: true, configurable: true });
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { __TAURI_INTERNALS__: {
      async invoke(method: string, args: { messages: { role: string; content: string }[] }) {
        calls++;
        assert.equal(method, "llm_chat");
        assert.match(args.messages[0].content, /kerno-diagram/);
        assert.match(args.messages[0].content, /Не выдавай HTML, SVG-разметку/);
        return {content: JSON.stringify({
          format: "markdown", contentMd: fixture, objectives: ["Найти касательную"],
          quiz: Array.from({ length: 3 }, (_, i) => ({
            promptMd: `Вопрос ${i + 1}`, options: ["a", "b", "c"], correctIndex: 0, explanationMd: "a",
          })),
          theses: [], sourceIds: [],
        })};
      },
    } },
  });
  try {
    const lesson = await generateLesson({
      course: { id: "course-1", title: "Математика", description: "" }, courseSummary: "",
      module: { title: "Производные", description: "" },
      topic: { id: "lesson-1", title: "Касательная", summary: "" },
    });
    assert.equal(calls, 1);
    assert.equal(lesson.contentMd, fixture.trim());
  } finally {
    for (const [key, descriptor] of descriptors) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
});
