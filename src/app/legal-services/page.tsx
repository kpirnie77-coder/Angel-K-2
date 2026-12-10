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
  const hub = await buildPlaceHub(STATE, "services", page);
  return pageMetadata({
    title: page > 1 ? `Legal Services in Idaho — Page ${page}` : "Idaho Legal Services — Process Servers, Court Reporters & More",
    description: "Find Idaho process servers, court reporters, interpreters, investigators, legal aid programs and other legal support services, organized by city and county.",
    path: page > 1 ? `/legal-services?page=${page}` : "/legal-services",
    index: hub.indexable,
  });
}

export default async function Page({ searchParams }: Props) {
  const page = parsePage((await searchParams).page);
  const hub = await buildPlaceHub(STATE, "services", page);
  if (page > hub.result.pages) notFound();
  return <HubTemplate {...hub.result} crumbs={[{ name: "Home", href: "/" }, { name: "Legal Services in Idaho".replace(" in Idaho", ""), href: "/legal-services" }]} title="Legal Services in Idaho" intro={hub.intro} listings={hub.result.items} linkGroups={hub.groups} pageHref={(p) => (p > 1 ? `/legal-services?page=${p}` : "/legal-services")} />;
}
