import Link from "next/link";
import { ArrowRight, Lock } from "lucide-react";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { JsonLd } from "@/components/json-ld";
import { AdSlot } from "@/components/ads/ad-slot";
import { TOOLS, TOOL_DISCLAIMER, type ToolInfo } from "@/data/tools";
import { SITE_NAME } from "@/lib/seo";
import { siteUrl } from "@/lib/utils";

export type Faq = { q: string; a: string };
export type Source = { label: string; url: string; note?: string };

/**
 * Shared layout for a tool page: title block with a short, quotable answer (for search and AI answers),
 * the tool itself, an explanation, FAQ (with FAQPage schema), sources, related listings and links.
 *
 * Ads sit only between the explanation sections and at the foot of the page, each labeled
 * "Advertisement" by AdSlot, never inside the tool card or its results, and they're hidden when printing.
 */
export function ToolPage({
  info,
  lede,
  quickAnswer,
  children,
  explainer,
  faqs,
  sources,
  extraNotice,
}: {
  info: ToolInfo;
  lede: string;
  quickAnswer: { question: string; answer: string };
  children: React.ReactNode;
  explainer: React.ReactNode;
  faqs: Faq[];
  sources: Source[];
  extraNotice?: React.ReactNode;
}) {
  const url = siteUrl(info.path);
  const others = TOOLS.filter((t) => t.slug !== info.slug);
  return (
    <div className="tool-page">
      <div className="border-b border-border bg-surface print:hidden">
        <div className="mx-auto max-w-5xl px-4 pb-8 pt-6">
          <Breadcrumbs items={[{ name: "Home", href: "/" }, { name: "Free legal tools", href: "/tools" }, { name: info.shortName, href: info.path }]} />
          <p className="mt-6 text-sm font-bold uppercase tracking-wider text-primary">Free Idaho legal tool</p>
          <h1 className="mt-1 max-w-3xl text-3xl font-bold tracking-tight sm:text-4xl">{info.name}</h1>
          <p className="mt-3 max-w-3xl text-lg">{lede}</p>
          <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
            <li>Last checked against the official sources on {info.lastChecked}</li>
            <li className="inline-flex items-center gap-1.5">
              <Lock aria-hidden="true" className="size-4" />
              Private: your answers stay on your device
            </li>
          </ul>
          {extraNotice}
        </div>
      </div>

      <div className="mx-auto max-w-5xl px-4 py-8">
        <section aria-labelledby="quick-answer-heading" className="mb-8 rounded-lg border-l-4 border-primary bg-surface p-5 print:hidden">
          <h2 id="quick-answer-heading" className="text-lg font-bold">
            {quickAnswer.question}
          </h2>
          <p className="mt-2">{quickAnswer.answer}</p>
        </section>

        {children}

        <div className="mx-auto mt-12 max-w-3xl space-y-12 print:hidden">
          <section aria-labelledby="how-heading" className="prose-link space-y-4 text-lg [&_h3]:mt-6 [&_h3]:text-xl [&_h3]:font-bold [&_li]:ml-6 [&_ol]:list-decimal [&_ol]:space-y-2 [&_ul]:list-disc [&_ul]:space-y-2">
            {explainer}
          </section>

          <AdSlot variant="in-article" />

          <section aria-labelledby="faq-heading">
            <h2 id="faq-heading" className="text-2xl font-bold">
              Frequently asked questions
            </h2>
            <div className="mt-4 divide-y divide-border rounded-lg border border-border">
              {faqs.map((f) => (
                <details key={f.q} className="group p-4 [&_summary::-webkit-details-marker]:hidden">
                  <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 text-lg font-semibold">
                    <span>{f.q}</span>
                    <span aria-hidden="true" className="text-2xl leading-none text-primary group-open:rotate-45 motion-safe:transition-transform">
                      +
                    </span>
                  </summary>
                  <p className="mt-2 text-lg">{f.a}</p>
                </details>
              ))}
            </div>
          </section>

          <section aria-labelledby="help-heading" className="rounded-lg border border-border p-6">
            <h2 id="help-heading" className="text-2xl font-bold">
              Talk to an Idaho lawyer
            </h2>
            <p className="mt-2">A lawyer can tell you how the law applies to your facts. Browse Idaho providers by practice area:</p>
            <ul className="mt-3 space-y-2">
              {info.hubs.map((h) => (
                <li key={h.slug}>
                  <Link href={`/${h.slug}`} className="link inline-flex min-h-11 items-center gap-1 font-semibold">
                    {h.label}
                    <ArrowRight aria-hidden="true" className="size-4" />
                  </Link>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-sm text-muted-foreground">Listings are not endorsements or referrals. Regular listings are sorted alphabetically.</p>
          </section>

          <section aria-labelledby="sources-heading">
            <h2 id="sources-heading" className="text-2xl font-bold">
              Sources
            </h2>
            <ul className="prose-link mt-3 list-disc space-y-2 pl-6">
              {sources.map((s) => (
                <li key={s.url}>
                  <a href={s.url} rel="noopener">
                    {s.label}
                  </a>
                  {s.note ? <span className="text-muted-foreground"> ({s.note})</span> : null}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-sm text-muted-foreground">Checked against these sources on {info.lastChecked}. We recheck them when the court rules or statutes change.</p>
          </section>

          <section aria-labelledby="more-tools-heading">
            <h2 id="more-tools-heading" className="text-2xl font-bold">
              More free Idaho legal tools
            </h2>
            <ul className="mt-3 space-y-2">
              {others.map((t) => (
                <li key={t.slug}>
                  <Link href={t.path} className="link inline-flex min-h-11 items-center gap-1 font-semibold">
                    {t.name}
                    <ArrowRight aria-hidden="true" className="size-4" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          <p className="text-sm text-muted-foreground">{TOOL_DISCLAIMER}</p>

          <AdSlot variant="footer" />
        </div>
      </div>

      <JsonLd
        data={[
          {
            "@context": "https://schema.org",
            "@type": "WebApplication",
            name: info.name,
            url,
            description: info.description,
            applicationCategory: "UtilitiesApplication",
            operatingSystem: "Any",
            browserRequirements: "Requires JavaScript",
            isAccessibleForFree: true,
            inLanguage: "en-US",
            dateModified: info.updated,
            offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
            areaServed: { "@type": "State", name: "Idaho" },
            publisher: { "@type": "Organization", name: SITE_NAME, url: siteUrl("/") },
            citation: sources.map((s) => s.url),
          },
          {
            "@context": "https://schema.org",
            "@type": "FAQPage",
            mainEntity: [quickAnswer, ...faqs.map((f) => ({ question: f.q, answer: f.a }))].map((f) => ({ "@type": "Question", name: f.question, acceptedAnswer: { "@type": "Answer", text: f.answer } })),
          },
        ]}
      />
    </div>
  );
}
