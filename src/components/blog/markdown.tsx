import Link from "next/link";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Children, isValidElement, type ReactNode } from "react";
import { youtubeId } from "@/lib/blog/validate";
import { YouTubeEmbed } from "./youtube-embed";

/**
 * Renders an article body. Posts are stored as MDX-compatible Markdown, but the
 * site never compiles or runs MDX: raw HTML and JSX are dropped, so a draft
 * can't inject markup or scripts. Internal links use next/link; outside links
 * open in the same tab and are marked as external for screen readers.
 */
export function Markdown({ source }: { source: string }) {
  return (
    <div className="article-body">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        skipHtml
        components={{
          h1: ({ children }) => <h2>{children}</h2>,
          a: ({ href = "", children }) =>
            href.startsWith("/") ? (
              <Link href={href}>{children}</Link>
            ) : (
              <a href={href} rel="noopener">
                {children}
                <span className="sr-only"> (external site)</span>
              </a>
            ),
          img: () => null,
          // A paragraph that is only a YouTube link becomes an embedded video.
          p: ({ children }) => {
            const only = Children.toArray(children).filter((c) => !(typeof c === "string" && !c.trim()));
            if (only.length === 1 && isValidElement<{ href?: string; children?: ReactNode }>(only[0])) {
              const href = only[0].props.href ?? "";
              const id = youtubeId(href);
              if (id) return <YouTubeEmbed id={id} url={href} title={textOf(only[0].props.children) || "Video"} />;
            }
            return <p>{children}</p>;
          },
          table: ({ children }) => (
            <div className="relative overflow-x-auto" tabIndex={0} role="region" aria-label="Table">
              <table>{children}</table>
            </div>
          ),
        }}
      >
        {source}
      </ReactMarkdown>
    </div>
  );
}

/** Plain text of rendered link children (the link's own words). */
function textOf(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (isValidElement<{ children?: ReactNode }>(node)) return textOf(node.props.children);
  return "";
}
