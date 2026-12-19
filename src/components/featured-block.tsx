import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { FEATURED_DISCLOSURE } from "@/data/disclaimers";
import { getFeatured, type Scope } from "@/lib/featured";
import { formatPhone } from "@/lib/normalize";

/**
 * Paid placements, visually and semantically separate from organic results.
 * Each card names the responsible firm and its office address (IRPC 7.2(d)),
 * and links carry rel="sponsored".
 */
export async function FeaturedBlock({ scope, headingLevel = 2 }: { scope: Scope | null; headingLevel?: 2 | 3 }) {
  if (!scope) return null;
  const orgs = await getFeatured(scope);
  if (!orgs.length) return null;
  const H = `h${headingLevel}` as "h2" | "h3";
  return (
    <section aria-labelledby="featured-heading" className="featured-block mb-10 rounded-lg border border-featured-accent bg-featured-bg p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <H id="featured-heading" className="text-xl font-bold text-featured-foreground">
          Featured <span className="text-base font-semibold">(paid placement)</span>
        </H>
        <Link href="/advertising-disclosure" className="text-sm font-semibold text-featured-foreground underline underline-offset-4">
          About featured listings
        </Link>
      </div>
      <p className="mt-1 text-sm text-featured-foreground">{FEATURED_DISCLOSURE}</p>
      <ul className="mt-4 space-y-3">
        {orgs.map((o) => {
          const phone = formatPhone(o.phone);
          return (
            <li key={o.id}>
              <article className="flex gap-4 rounded-md border border-featured-accent bg-background p-4">
                <Avatar name={o.name} src={o.logoUrl} />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold uppercase tracking-wide text-featured-foreground">Sponsored</p>
                  <H className="text-lg font-bold">
                    <Link href={`/listing/${o.slug}`} rel="sponsored" className="link">
                      {o.name}
                    </Link>
                  </H>
                  <p className="text-sm">{o.categories.slice(0, 3).map((c) => c.category.name).join(" · ")}</p>
                  <p className="text-sm text-muted-foreground">
                    Responsible firm: {o.name}, {[o.addressLine1, o.city].filter(Boolean).join(", ")}, ID {o.postalCode ?? ""}
                  </p>
                  {phone ? (
                    <p className="mt-1 text-sm">
                      <a href={`tel:${o.phone}`} rel="sponsored" className="link" data-gtag="call_click">
                        <span className="sr-only">Call {o.name} at </span>
                        {phone}
                      </a>
                    </p>
                  ) : null}
                </div>
              </article>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
