import ReactMarkdown, { type Components } from "react-markdown";
import { planInlineFormatting } from "@/lib/billing/plan-markdown";

const markdownComponents: Components = {
  a: ({ children, ...props }) => (
    <a
      {...props}
      className="font-medium text-primary underline underline-offset-2"
      rel="noreferrer noopener"
      target="_blank"
    >
      {children}
    </a>
  ),
  blockquote: ({ children }) => (
    <blockquote className="border-l-2 border-primary/40 pl-3 text-muted-foreground">
      {children}
    </blockquote>
  ),
  code: ({ children }) => (
    <code className="rounded bg-muted px-1 py-0.5 font-mono text-[0.9em] break-words">
      {children}
    </code>
  ),
  h1: ({ children }) => (
    <h3 className="text-base leading-snug font-bold">{children}</h3>
  ),
  h2: ({ children }) => (
    <h3 className="text-base leading-snug font-bold">{children}</h3>
  ),
  h3: ({ children }) => (
    <h3 className="text-sm leading-snug font-bold">{children}</h3>
  ),
  h4: ({ children }) => (
    <h3 className="text-sm leading-snug font-semibold">{children}</h3>
  ),
  h5: ({ children }) => (
    <h3 className="text-sm leading-snug font-semibold">{children}</h3>
  ),
  h6: ({ children }) => (
    <h3 className="text-sm leading-snug font-semibold">{children}</h3>
  ),
  img: ({ alt }) => (alt ? <span>{alt}</span> : null),
  li: ({ children }) => <li className="pl-1">{children}</li>,
  ol: ({ children }) => (
    <ol className="list-decimal space-y-1 pl-5">{children}</ol>
  ),
  p: ({ children }) => <p className="whitespace-pre-wrap">{children}</p>,
  pre: ({ children }) => (
    <pre className="max-w-full overflow-x-auto whitespace-pre-wrap break-words rounded-lg bg-muted p-3 text-sm">
      {children}
    </pre>
  ),
  strong: ({ children }) => <strong className="font-bold">{children}</strong>,
  ul: ({ children }) => (
    <ul className="list-disc space-y-1 pl-5">{children}</ul>
  ),
};

const planElements = ["p", "strong", "em", "u", "s", "del", "ul", "ol", "li", "br", "h1", "h2", "h3", "h4", "h5", "h6", "blockquote", "code", "pre", "hr"];

export function MarkdownContent({ content, variant = "default", className = "" }: { content: string; variant?: "default" | "plan"; className?: string }) {
  const plan = variant === "plan";
  return (
    <div className={`min-w-0 space-y-2 break-words text-sm leading-6 [&_p+p]:mt-2 ${className}`}>
      <ReactMarkdown
        components={markdownComponents}
        {...(plan ? {
          rehypePlugins: [planInlineFormatting],
          allowedElements: planElements,
          unwrapDisallowed: true,
          skipHtml: true,
        } : {})}
      >{content}</ReactMarkdown>
    </div>
  );
}
