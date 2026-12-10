"use client";

import { useEffect, useRef } from "react";

/**
 * A status or error message shown after a form redirects back to the page.
 * Next drops the URL fragment on server-action redirects, so the message may be
 * far below the fold: move keyboard and screen-reader focus to it and scroll it
 * into view, so it is both seen and announced.
 *
 * Give it `key={message}` where messages can follow each other on the same page:
 * React would otherwise keep the mounted Flash and not move focus again.
 */
export function Flash({ ok = true, children }: { ok?: boolean; children: React.ReactNode }) {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
    ref.current?.scrollIntoView({ block: "center" });
  }, []);
  return (
    <p ref={ref} tabIndex={-1} role={ok ? "status" : "alert"} className={`mt-3 rounded-lg border-2 p-3 font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-ring ${ok ? "border-success" : "border-danger"}`}>
      {children}
    </p>
  );
}
