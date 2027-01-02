import Link from "next/link";
import { ArrowRight, Calculator, FileSignature, ShieldCheck } from "lucide-react";
import { TOOLS } from "@/data/tools";

const ICONS: Record<string, typeof Calculator> = {
  "idaho-child-support-calculator": Calculator,
  "idaho-power-of-attorney-form": FileSignature,
  "idaho-expungement-eligibility-checker": ShieldCheck,
};

/**
 * Cards for the free tools. Each card's title link covers the card (one tab stop, one link for screen
 * readers); the focus outline moves to the card via .tool-cards in globals.css.
 */
export function ToolsGrid({ headingLevel = 3 }: { headingLevel?: 2 | 3 }) {
  const H = headingLevel === 2 ? "h2" : "h3";
  return (
    <ul className="tool-cards grid gap-5 md:grid-cols-3">
      {TOOLS.map((t) => {
        const Icon = ICONS[t.slug] ?? Calculator;
        return (
          <li key={t.slug}>
            <article className="relative flex h-full flex-col rounded-xl border border-border bg-background p-6 shadow-sm transition-shadow hover:shadow-md">
              <span aria-hidden="true" className="inline-flex size-12 items-center justify-center rounded-lg bg-surface text-primary">
                <Icon className="size-7" />
              </span>
              <H className="mt-4 text-xl font-bold">
                <Link href={t.path} className="card-link text-foreground after:absolute after:inset-0 hover:underline">
                  {t.name}
                </Link>
              </H>
              <p className="mt-2 flex-1">{t.teaser}</p>
              <p className="mt-4 text-sm font-semibold text-muted-foreground">You get: {t.gets.toLowerCase()}</p>
              <p aria-hidden="true" className="mt-3 inline-flex items-center gap-1 font-semibold text-primary">
                Open the free tool <ArrowRight className="size-4" />
              </p>
            </article>
          </li>
        );
      })}
    </ul>
  );
}

/** Home page section. */
export function ToolsSection() {
  return (
    <section aria-labelledby="tools-heading">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div>
          <p className="text-sm font-bold uppercase tracking-wider text-primary">Free and private</p>
          <h2 id="tools-heading" className="text-2xl font-bold sm:text-3xl">
            Free Idaho legal tools
          </h2>
          <p className="mt-1 max-w-2xl text-muted-foreground">Built from Idaho&apos;s own rules and statutes. Everything runs in your browser, so nothing you enter is sent or saved.</p>
        </div>
        <Link href="/tools" className="link inline-flex min-h-11 items-center gap-1 font-semibold">
          About these tools
          <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      </div>
      <div className="mt-6">
        <ToolsGrid />
      </div>
    </section>
  );
}
