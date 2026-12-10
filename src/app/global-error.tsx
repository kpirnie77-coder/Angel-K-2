"use client";

import { useEffect } from "react";
import "./globals.css";

/** Last-resort error page, used when the root layout itself fails. Plain HTML so it can't fail the same way. */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <html lang="en-US">
      <head>
        <title>Something went wrong | IdahoLegal.org</title>
        <meta name="robots" content="noindex" />
      </head>
      <body>
        <main className="mx-auto max-w-3xl px-4 py-12">
          <p className="text-lg font-bold">IdahoLegal.org</p>
          <h1 className="mt-6 text-3xl font-bold">Something went wrong</h1>
          <p className="mt-3 text-lg">The site couldn&apos;t load this page. Please try again in a moment.</p>
          {error.digest ? <p className="mt-2 text-sm">Reference: {error.digest}</p> : null}
          <div className="mt-6 flex flex-wrap gap-4">
            <button type="button" onClick={reset} className="inline-flex min-h-11 items-center rounded-md bg-primary px-4 font-semibold text-primary-foreground">
              Try again
            </button>
            {/* A full page load on purpose: the app shell is what failed. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/" className="link inline-flex min-h-11 items-center">
              Go to the home page
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
