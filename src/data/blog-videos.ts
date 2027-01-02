/**
 * Search details for YouTube videos embedded in blog articles, keyed by video id.
 * An article gets VideoObject structured data only for embedded videos listed here,
 * since Google needs a name, description and upload date that the Markdown link
 * alone doesn't carry.
 */
export type BlogVideo = { name: string; description: string; uploadDate: string; duration?: string };

export const BLOG_VIDEOS: Record<string, BlogVideo> = {
  "wn6yb-tfLTg": {
    name: "How Much Is Child Support in Idaho? Free 2027 Calculator Explained (Rule 120)",
    description:
      "Idaho Legal's explainer on how Idaho child support is calculated under Rule 120, as amended November 16, 2026, and how IdahoLegal.org's free calculator handles shared custody, child care, health insurance and the $50 per child minimum.",
    uploadDate: "2027-01-02T00:12:00-07:00",
    duration: "PT7M36S",
  },
  amfjbmjDH0I: {
    name: "New Idaho Laws 2027: Medicaid Work Rules, Cash-Pay Health Care and 5 More Changes",
    description:
      "Idaho Legal's explainer on seven Idaho laws that take effect January 1, 2027: Medicaid expansion work requirements, cash-pay deductible credit, 60-day insurance notices, oral cancer drug parity, the new guardianship law, the 120-night rule for legislative candidates and partisan ACHD elections.",
    uploadDate: "2026-12-31T20:03:00-07:00",
    duration: "PT9M19S",
  },
  n1ykImGnHzE: {
    name: "New Idaho laws take effect in 2027. Here's what you need to know",
    description: "KTVB's overview of the Idaho laws taking effect in the new year.",
    uploadDate: "2026-12-29",
    duration: "PT1M14S",
  },
};
