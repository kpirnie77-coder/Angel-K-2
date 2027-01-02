import Link from "next/link";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { JsonLd } from "@/components/json-ld";
import { ToolsGrid } from "@/components/tools/tools-grid";
import { TOOLS, TOOL_DISCLAIMER } from "@/data/tools";
import { pageMetadata } from "@/lib/seo";
import { siteUrl } from "@/lib/utils";

export const metadata = pageMetadata({
  title: "Free Idaho Legal Tools: Child Support, Power of Attorney, Expungement",
  description: "Free, private Idaho legal tools: a Rule 120 child support calculator, a statutory power of attorney form builder and an expungement eligibility checker.",
  path: "/tools",
});

export default function Page() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      <Breadcrumbs items={[{ name: "Home", href: "/" }, { name: "Free legal tools", href: "/tools" }]} />
      <h1 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl">Free Idaho legal tools</h1>
      <p className="mt-3 max-w-3xl text-lg">
        Three free tools built from Idaho&apos;s own court rules and statutes. They show where every figure comes from, and they run entirely in your browser: nothing you enter is sent to us or saved.
      </p>
      <div className="mt-8">
        <ToolsGrid headingLevel={2} />
      </div>
      <section aria-labelledby="about-tools" className="prose-link mt-12 max-w-3xl space-y-4 text-lg">
        <h2 id="about-tools" className="text-2xl font-bold">
          How we build these tools
        </h2>
        <p>Each tool follows the official text: Idaho Rule of Family Law Procedure 120 for child support, Idaho Code § 15-12-301 for the power of attorney form, and Idaho Code § 67-3004 for expungement and shielding. Each page lists its sources and the date we last checked them.</p>
        <p>
          The tools give general information, not legal advice. When your situation has more moving parts than a tool can handle, our directory can help you find an Idaho <Link href="/family-law">family law</Link>, <Link href="/estate-planning">estate planning</Link> or{" "}
          <Link href="/criminal-defense">criminal defense</Link> lawyer.
        </p>
        <p className="text-base text-muted-foreground">{TOOL_DISCLAIMER}</p>
      </section>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "ItemList",
          name: "Free Idaho legal tools",
          itemListElement: TOOLS.map((t, i) => ({ "@type": "ListItem", position: i + 1, name: t.name, url: siteUrl(t.path) })),
        }}
      />
    </div>
  );
}
