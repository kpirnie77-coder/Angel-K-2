import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HubTemplate } from "@/components/hub-template";
import { FeaturedBlock } from "@/components/featured-block";
import { resolvePlace } from "@/lib/directory";
import { buildPlaceHub } from "@/lib/hubs";
import { parsePage, redirectOrNotFound } from "@/lib/redirects";
import { pageMetadata } from "@/lib/seo";

type Props = { params: Promise<{ place: string }>; searchParams: Promise<{ page?: string }> };

async function load({ params, searchParams }: Props) {
  const { place: slug } = await params;
  const place = await resolvePlace(slug);
  if (!place) return redirectOrNotFound(`/lawyers/${slug}`);
  const page = parsePage((await searchParams).page);
  return { place, page, hub: await buildPlaceHub(place, "lawyers", page) };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { place, page, hub } = await load(props);
  const kind = place.kind === "region" ? place.name : `${place.name}, Idaho`;
  return pageMetadata({
    title: page > 1 ? `Lawyers in ${kind} — Page ${page}` : `Lawyers in ${kind}`,
    description: `Find attorneys and law firms in ${kind}: ${hub.result.total} published listings with phone numbers, practice areas and sources. A directory, not a referral service.`,
    path: page > 1 ? `${hub.path}?page=${page}` : hub.path,
    index: hub.indexable,
  });
}

export default async function Page(props: Props) {
  const { place, page, hub } = await load(props);
  if (page > hub.result.pages) notFound();
  return (
    <HubTemplate featured={<FeaturedBlock scope={hub.scope} />}       {...hub.result}
      crumbs={hub.crumbs}
      title={hub.title}
      intro={hub.intro}
      listings={hub.result.items}
      linkGroups={hub.groups}
      place={place}
      faqs={hub.faqs}
      pageHref={(p) => (p > 1 ? `${hub.path}?page=${p}` : hub.path)}
    />
  );
}
