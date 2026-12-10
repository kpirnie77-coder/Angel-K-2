import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HubTemplate } from "@/components/hub-template";
import { FeaturedBlock } from "@/components/featured-block";
import { buildCategoryHub } from "@/lib/hubs";
import { parsePage, redirectOrNotFound } from "@/lib/redirects";
import { pageMetadata } from "@/lib/seo";

type Props = { params: Promise<{ practiceArea: string; place: string }>; searchParams: Promise<{ page?: string }> };

async function load({ params, searchParams }: Props) {
  const { practiceArea, place } = await params;
  const page = parsePage((await searchParams).page);
  const hub = await buildCategoryHub(practiceArea, place, page);
  if (!hub) return redirectOrNotFound(`/${practiceArea}/${place}`);
  return { page, hub };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { page, hub } = await load(props);
  return pageMetadata({
    title: page > 1 ? `${hub.title} — Page ${page}` : hub.title,
    description: `${hub.title}: ${hub.result.total} published listings with phone numbers, office locations and sources. Compare options and contact providers directly.`,
    path: page > 1 ? `${hub.path}?page=${page}` : hub.path,
    index: hub.indexable,
  });
}

export default async function Page(props: Props) {
  const { page, hub } = await load(props);
  if (page > hub.result.pages) notFound();
  return (
    <HubTemplate featured={<FeaturedBlock scope={hub.scope} />}       {...hub.result}
      crumbs={hub.crumbs}
      title={hub.title}
      intro={hub.intro}
      listings={hub.result.items}
      linkGroups={hub.groups}
      place={hub.place}
      faqs={hub.faqs}
      pageHref={(p) => (p > 1 ? `${hub.path}?page=${p}` : hub.path)}
    />
  );
}
