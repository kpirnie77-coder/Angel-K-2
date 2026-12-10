import type { Category } from "@prisma/client";
import type { Place } from "@/lib/directory";
import { REGIONS } from "@/data/idaho-geography";

const ORDINAL = ["", "First", "Second", "Third", "Fourth", "Fifth", "Sixth", "Seventh"];

export function districtName(n: number | null | undefined) {
  return n ? `${ORDINAL[n]} Judicial District` : null;
}

/** City/county-specific intro (60+ words). Built only from facts in Appendix A, never invented. */
export function placeIntro(place: Place, total: number, category?: Pick<Category, "name" | "description"> | null, audienceSubject?: string): string[] {
  const subject = category ? `${category.name.toLowerCase()} providers` : (audienceSubject ?? "attorneys, law firms and legal service providers");
  const count = total === 0 ? "No" : total.toLocaleString("en-US");
  const listingWord = total === 1 ? "listing" : "listings";
  const catLine = category?.description ? ` ${category.description}` : "";
  switch (place.kind) {
    case "state":
      return [
        `${count} published ${listingWord} for ${subject} across Idaho's 44 counties and seven judicial districts.${catLine}`,
        "Browse by city or county below, or search by name or legal issue. Every listing shows where its information came from and when we last checked it, and no listing is a recommendation.",
      ];
    case "region": {
      const def = REGIONS.find((r) => r.slug === place.slug);
      return [
        `${place.name} covers ${def?.blurb ?? "several Idaho counties"}. This page lists ${subject} in its ${place.counties.length} counties: ${place.counties.map((c) => c.name.replace(/ County$/, "")).join(", ")}.${catLine}`,
        `We currently have ${count.toLowerCase()} published ${listingWord} here. Choose a county or city to narrow the list, and confirm details such as office hours directly with each provider.`,
      ];
    }
    case "county": {
      const d = districtName(place.region.judicialDistrict);
      return [
        `${place.name} is part of Idaho's ${d ?? "court system"}, and its county seat is ${place.region.countySeat}. District and magistrate court matters for the county are heard there. This page lists ${subject} with offices in ${place.name}${place.cities.length ? `, including ${place.cities.map((c) => c.name).join(", ")}` : ""}.${catLine}`,
        `We currently have ${count.toLowerCase()} published ${listingWord} for the county. Listings are sorted alphabetically; paid featured placements, when present, are labeled and shown separately.`,
      ];
    }
    case "city": {
      const d = districtName(place.region.judicialDistrict);
      return [
        `${place.name} is in ${place.county.name}${d ? ` in Idaho's ${d}` : ""}. The county seat, where district court cases for the county are filed, is ${place.county.countySeat}. This page lists ${subject} with an office in ${place.name}.${catLine}`,
        `We currently have ${count.toLowerCase()} published ${listingWord} in ${place.name}. If you don't find the right fit, look at nearby cities in ${place.county.name} or search statewide; many Idaho lawyers handle cases outside their home city.`,
      ];
    }
  }
}

export type Faq = { q: string; a: string };

/** Locally relevant FAQ built from verifiable facts. Rendered visibly, so FAQPage JSON-LD is allowed. */
export function placeFaq(place: Place, category?: Pick<Category, "name"> | null): Faq[] {
  const where = place.kind === "state" ? "Idaho" : place.name;
  const faqs: Faq[] = [];
  if (place.kind === "county" || place.kind === "city") {
    const county = place.kind === "county" ? place.region : place.county;
    const d = districtName(county.judicialDistrict);
    faqs.push({
      q: `Which court handles cases in ${where}?`,
      a: `${county.name} is in Idaho's ${d}. District court and magistrate court cases for the county are handled at the county courthouse in ${county.countySeat}. Case records can be searched through the Idaho courts' iCourt portal.`,
    });
  }
  faqs.push(
    {
      q: `How do I check that a lawyer in ${where} is licensed?`,
      a: "Search the attorney roster published by the Idaho State Bar. It shows whether a lawyer is admitted in Idaho and whether their license is active. We link each attorney profile back to that roster once we've verified it.",
    },
    {
      q: `Is there free or low-cost legal help in ${where}?`,
      a: "Idaho Legal Aid Services helps qualifying low-income Idahoans with civil matters, and the Idaho State Bar runs a Lawyer Referral Service. You can also look under Legal Aid & Pro Bono in this directory.",
    },
    {
      q: `Does IdahoLegal.org recommend ${category ? `${category.name.toLowerCase()} lawyers` : "lawyers"}?`,
      a: "No. This is a directory, not a referral service. Listings are sorted alphabetically, featured listings are paid and clearly labeled, and no listing is an endorsement.",
    },
  );
  return faqs;
}

export function faqJsonLd(faqs: Faq[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  };
}
