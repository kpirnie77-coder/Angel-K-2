"use client";

import { useEffect } from "react";
import Link from "next/link";

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <div className="mx-auto max-w-3xl px-4 py-12" role="alert">
      <h1 className="text-3xl font-bold">Something went wrong</h1>
      <p className="mt-3 text-lg">We couldn&apos;t load this page. Please try again in a moment.</p>
      {error.digest ? <p className="mt-2 text-sm text-muted-foreground">Reference: {error.digest}</p> : null}
      <div className="mt-6 flex gap-4">
        <button type="button" onClick={reset} className="inline-flex min-h-11 items-center rounded-md bg-primary px-4 font-semibold text-primary-foreground">
          Try again
        </button>
        <Link href="/" className="link inline-flex min-h-11 items-center">
          Go to the home page
        </Link>
      </div>
    </div>
  );
}
