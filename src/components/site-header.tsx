import Link from "next/link";
import { ThemeToggle } from "@/components/theme-toggle";

const NAV = [
  { href: "/lawyers", label: "Lawyers" },
  { href: "/law-firms", label: "Law firms" },
  { href: "/legal-services", label: "Legal services" },
  { href: "/#practice-areas", label: "Practice areas" },
  { href: "/blog", label: "News & Guides" },
  { href: "/tools", label: "Free tools" },
  { href: "/advertise", label: "Advertise" },
];

export function SiteHeader() {
  return (
    <header className="border-b border-border bg-background">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3 lg:gap-x-4">
        <Link href="/" className="inline-flex shrink-0 items-center rounded-md dark:bg-white dark:px-2 dark:py-1">
          {/* eslint-disable-next-line @next/next/no-img-element -- small static brand file, already sized */}
          <img
            src="/brand/logo.webp"
            alt="IdahoLegal.org, Idaho Legal Web Directory, home"
            width={497}
            height={144}
            className="h-11 w-auto sm:h-12"
            fetchPriority="high"
          />
        </Link>
        <nav aria-label="Main">
          <ul className="flex flex-wrap items-center gap-x-1 gap-y-1">
            {NAV.map((n) => (
              <li key={n.href}>
                <Link href={n.href} className="inline-flex min-h-11 items-center rounded-md px-3 font-medium lg:px-2.5 text-foreground hover:bg-surface hover:underline">
                  {n.label}
                </Link>
              </li>
            ))}
            <li>
              <Link href="/search" className="inline-flex min-h-11 items-center rounded-md px-3 font-medium lg:px-2.5 text-foreground hover:bg-surface hover:underline">
                Search
              </Link>
            </li>
          </ul>
        </nav>
        <ThemeToggle />
      </div>
    </header>
  );
}
