import type { Prisma } from "@prisma/client";

/** Posts are visible once PUBLISHED, or SCHEDULED and their time has come. */
export const livePostWhere = (now = new Date()): Prisma.BlogPostWhereInput => ({ status: { in: ["PUBLISHED", "SCHEDULED"] }, publishedAt: { lte: now } });
