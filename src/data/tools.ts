/**
 * Free Idaho legal tools (owner request, January 2, 2027). Each tool runs entirely in the visitor's
 * browser: nothing typed into it is sent to the server or saved.
 */

export type ToolInfo = {
  slug: string;
  path: string;
  /** H1 and link text. */
  name: string;
  /** Short label for cards and breadcrumbs. */
  shortName: string;
  /** <title> (the layout appends " | IdahoLegal.org"). */
  title: string;
  /** Meta description, 150–160 characters. */
  description: string;
  /** One or two sentences for cards. */
  teaser: string;
  /** What the visitor leaves with, for cards. */
  gets: string;
  /** Practice-area hubs the tool leads to. */
  hubs: { slug: string; label: string }[];
  lastChecked: string;
  /** ISO date for sitemap lastmod and schema dateModified. */
  updated: string;
};

export const TOOLS: ToolInfo[] = [
  {
    slug: "idaho-child-support-calculator",
    path: "/tools/idaho-child-support-calculator",
    name: "Idaho Child Support Calculator",
    shortName: "Child support calculator",
    title: "Idaho Child Support Calculator (Rule 120, Updated Nov. 2026)",
    description:
      "Free Idaho child support calculator using Rule 120 as amended Nov. 16, 2026. Estimate support for sole, shared or split custody, with every step shown.",
    teaser: "Estimate monthly child support under Idaho's guidelines, with shared custody, child care and health insurance, and see every step of the math.",
    gets: "A monthly estimate with the math shown",
    hubs: [
      { slug: "child-custody", label: "Child custody and support lawyers" },
      { slug: "family-law", label: "Family law attorneys" },
    ],
    lastChecked: "January 2, 2027",
    updated: "2027-01-02",
  },
  {
    slug: "idaho-power-of-attorney-form",
    path: "/tools/idaho-power-of-attorney-form",
    name: "Idaho Power of Attorney Form Builder",
    shortName: "Power of attorney builder",
    title: "Free Idaho Power of Attorney Form (Statutory Form Builder)",
    description:
      "Fill in Idaho's statutory power of attorney form (Idaho Code 15-12-301) free online, with each power explained, then print it to initial, sign and notarize.",
    teaser: "Fill in Idaho's official statutory power of attorney form with plain-language help on every section, then print it to initial, sign and notarize.",
    gets: "A filled-in form ready to print",
    hubs: [
      { slug: "estate-planning", label: "Estate planning lawyers" },
      { slug: "elder-law", label: "Elder law attorneys" },
    ],
    lastChecked: "January 2, 2027",
    updated: "2027-01-02",
  },
  {
    slug: "idaho-expungement-eligibility-checker",
    path: "/tools/idaho-expungement-eligibility-checker",
    name: "Idaho Expungement and Record Shielding Checker",
    shortName: "Record-clearing checker",
    title: "Idaho Expungement & Clean Slate Eligibility Checker",
    description:
      "See if you may qualify to expunge or shield an Idaho criminal record under Idaho Code 67-3004, the earliest date you could file and which form to use.",
    teaser: "Answer a few private questions to see whether you may be able to expunge or shield an Idaho record, the earliest date to file and the official form.",
    gets: "A likely path, a date and the official form",
    hubs: [{ slug: "criminal-defense", label: "Criminal defense attorneys" }],
    lastChecked: "January 2, 2027",
    updated: "2027-01-02",
  },
];

export function tool(slug: string): ToolInfo {
  const t = TOOLS.find((x) => x.slug === slug);
  if (!t) throw new Error(`Unknown tool ${slug}`);
  return t;
}

/** Shown on every tool page. New copy (not Appendix D); needs the same attorney review as the tools themselves. */
export const TOOL_DISCLAIMER =
  "This tool gives general information about Idaho law. It is not legal advice, it does not create an attorney-client relationship, and a court or agency may reach a different result. IdahoLegal.org is a directory, not a law firm. Nothing you enter is sent to us or saved: the tool runs only in your browser.";
