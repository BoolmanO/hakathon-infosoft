import type { ReactElement } from "react";
import ReactMarkdown from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import "katex/dist/katex.min.css";

export function Markdown({ children, links = true, format = "markdown" }: {
  children: string;
  links?: boolean;
  format?: "markdown" | "text";
}): ReactElement {
  if (format === "text") return <div className="markdown min-w-0 whitespace-pre-wrap wrap-anywhere">{children}</div>;
  return (
    <div className="markdown min-w-0 wrap-anywhere">
      <ReactMarkdown
        skipHtml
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
