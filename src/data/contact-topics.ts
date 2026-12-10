/** Contact form topics, kept free of zod so the client form stays small. */
export const CONTACT_TOPICS = {
  correction: "Correct a listing",
  "report-review": "Report a review",
  featured: "Featured listings or billing",
  accessibility: "Report an accessibility barrier",
  privacy: "Privacy or data request",
  other: "Something else",
} as const;
export type ContactTopic = keyof typeof CONTACT_TOPICS;
