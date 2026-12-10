import Link from "next/link";
import { ThemeToggle } from "@/components/theme-toggle";

const NAV = [
  { href: "/lawyers", label: "Lawyers" },
  { href: "/law-firms", label: "Law firms" },
  { href: "/legal-services", label: "Legal services" },
  { href: "/#practice-areas", label: "Practice areas" },
  { href: "/blog", label: "Blog" },
  { href: "/advertise", label: "Advertise" },
];

export function SiteHeader() {
  return (
    <header className="border-b border-border bg-background">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3">
        <Link href="/" className="text-xl font-bold tracking-tight text-foreground">
          Idaho<span className="text-primary">Legal</span>.org
          <span className="sr-only"> — home</span>
        </Link>
        <nav aria-label="Main">
          <ul className="flex flex-wrap items-center gap-x-1 gap-y-1">
            {NAV.map((n) => (
              <li key={n.href}>
                <Link href={n.href} className="inline-flex min-h-11 items-center rounded-md px-3 font-medium text-foreground hover:bg-surface hover:underline">
                  {n.label}
                </Link>
              </li>
            ))}
            <li>
              <Link href="/search" className="inline-flex min-h-11 items-center rounded-md px-3 font-medium text-foreground hover:bg-surface hover:underline">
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
