import type { Metadata } from "next";
import { HubTemplate } from "@/components/hub-template";
import { FeaturedBlock } from "@/components/featured-block";
import { STATE } from "@/lib/directory";
import { buildPlaceHub } from "@/lib/hubs";
import { parsePage } from "@/lib/redirects";
import { pageMetadata } from "@/lib/seo";
import { notFound } from "next/navigation";

type Props = { searchParams: Promise<{ page?: string }> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const page = parsePage((await searchParams).page);
  const hub = await buildPlaceHub(STATE, "lawyers", page);
  return pageMetadata({
    title: page > 1 ? `Idaho Lawyers — Page ${page}` : "Find a Lawyer in Idaho by City, County & Practice Area",
    description: "Browse Idaho attorneys and law firms by region, county, city and practice area. Every listing shows its sources. Listings are not endorsements.",
    path: page > 1 ? `/lawyers?page=${page}` : "/lawyers",
    index: hub.indexable,
  });
}

export default async function Page({ searchParams }: Props) {
  const page = parsePage((await searchParams).page);
  const hub = await buildPlaceHub(STATE, "lawyers", page);
  if (page > hub.result.pages) notFound();
  return <HubTemplate featured={<FeaturedBlock scope={hub.scope} />} {...hub.result} crumbs={hub.crumbs} title={hub.title} intro={hub.intro} listings={hub.result.items} linkGroups={hub.groups} pageHref={(p) => (p > 1 ? `/lawyers?page=${p}` : "/lawyers")} />;
}
