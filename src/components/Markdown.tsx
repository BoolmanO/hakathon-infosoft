import { isValidElement, type ReactElement, type ReactNode } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import { LessonDiagram } from "@/components/LessonDiagram";

const lessonHeading: Components["h2"] = ({ node: _node, ...props }) => <h2 {...props} tabIndex={-1} />;

const lessonComponents: Components = {
  h1: lessonHeading,
  h2: lessonHeading,
  pre: ({ children }) => {
    if (isValidElement<{ className?: string; children?: ReactNode }>(children)
      && children.type === "code" && children.props.className?.split(/\s+/).includes("language-kerno-diagram")
      && typeof children.props.children === "string") {
      return <LessonDiagram source={children.props.children} />;
    }
    return <pre tabIndex={0} aria-label="Блок кода">{children}</pre>;
  },
  table: ({ children }) => (
    <div className="lesson-table" role="region" aria-label="Таблица" tabIndex={0}>
      <table>{children}</table>
    </div>
  ),
  a: ({ node: _node, href, ...props }) => (
    <a {...props} href={href} onClick={(event) => {
      if (!href?.startsWith("#") || href.startsWith("#/")) return;
      event.preventDefault();
      const target = document.getElementById(href.slice(1));
      if (!target || !event.currentTarget.closest(".markdown")?.contains(target)) return;
      if (!target.hasAttribute("tabindex")) target.tabIndex = -1;
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: "nearest" });
    }} />
  ),
  span: ({ node: _node, className, ...props }) => (
    <span className={className} {...props} tabIndex={className?.split(" ").includes("katex-display") ? 0 : props.tabIndex} />
  ),
};

export function Markdown({ children, links = true, format = "markdown", lesson = false }: {
  children: string;
  links?: boolean;
  lesson?: boolean;
  format?: "markdown" | "text";
}): ReactElement {
  if (format === "text") return <div className="markdown min-w-0 whitespace-pre-wrap wrap-anywhere">{children}</div>;
  return (
    <div className="markdown min-w-0 wrap-anywhere">
      <ReactMarkdown
        components={lesson ? lessonComponents : undefined}
        skipHtml
        remarkRehypeOptions={{ footnoteLabel: "Примечания", footnoteBackLabel: "Вернуться к тексту" }}
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex, rehypeHighlight]}
        disallowedElements={links ? undefined : ["a"]}
        unwrapDisallowed
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
