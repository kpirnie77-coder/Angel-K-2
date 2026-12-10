import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HubTemplate } from "@/components/hub-template";
import { STATE } from "@/lib/directory";
import { buildPlaceHub } from "@/lib/hubs";
import { parsePage } from "@/lib/redirects";
import { pageMetadata } from "@/lib/seo";

type Props = { searchParams: Promise<{ page?: string }> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const page = parsePage((await searchParams).page);
  const hub = await buildPlaceHub(STATE, "firms", page);
  return pageMetadata({
    title: page > 1 ? `Law Firms in Idaho — Page ${page}` : "Find an Idaho Law Firm",
    description: "Browse Idaho law firms by city, county and practice area. Every listing shows where its information came from. Listings are not endorsements.",
    path: page > 1 ? `/law-firms?page=${page}` : "/law-firms",
    index: hub.indexable,
  });
}

export default async function Page({ searchParams }: Props) {
  const page = parsePage((await searchParams).page);
  const hub = await buildPlaceHub(STATE, "firms", page);
  if (page > hub.result.pages) notFound();
  return <HubTemplate {...hub.result} crumbs={[{ name: "Home", href: "/" }, { name: "Law Firms in Idaho".replace(" in Idaho", ""), href: "/law-firms" }]} title="Law Firms in Idaho" intro={hub.intro} listings={hub.result.items} linkGroups={hub.groups} pageHref={(p) => (p > 1 ? `/law-firms?page=${p}` : "/law-firms")} />;
}
