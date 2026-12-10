import Link from "next/link";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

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
