import Link from "next/link";
import { Avatar } from "@/components/avatar";
import type { ListingSummary } from "@/lib/directory";
import { formatPhone } from "@/lib/normalize";

const TYPE_LABEL = { FIRM: "Law firm", SOLO: "Solo attorney", SERVICE: "Legal service", COURT: "Court", GOV: "Government office", NONPROFIT: "Nonprofit" } as const;

export function ListingCard({ org, headingLevel = 3, sponsored = false }: { org: ListingSummary; headingLevel?: 2 | 3; sponsored?: boolean }) {
  const H = `h${headingLevel}` as "h2" | "h3";
  const cats = org.categories.slice(0, 3).map((c) => c.category.name);
  const phone = formatPhone(org.phone);
  return (
    <article className="flex gap-4 rounded-lg border border-border bg-background p-4">
      <Avatar name={org.name} src={org.logoUrl} />
      <div className="min-w-0 flex-1">
        <H className="text-lg font-bold leading-snug">
          <Link href={`/listing/${org.slug}`} className="link" rel={sponsored ? "sponsored" : undefined}>
            {org.name}
          </Link>
        </H>
        <p className="text-sm text-muted-foreground">
          {TYPE_LABEL[org.entityType]} · {org.city}, {org.county} County
        </p>
        {cats.length ? <p className="mt-1 text-sm">{cats.join(" · ")}</p> : null}
        {phone ? (
          <p className="mt-2 text-sm">
            <a href={`tel:${org.phone}`} className="link" data-gtag="call_click">
              <span className="sr-only">Call {org.name} at </span>
              {phone}
            </a>
          </p>
        ) : null}
      </div>
    </article>
  );
}
