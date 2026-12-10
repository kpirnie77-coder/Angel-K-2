import type { Prisma, PrismaClient, SlotScopeType } from "@prisma/client";
import { prisma } from "@/lib/db";
import { listingInclude, type ListingSummary } from "@/lib/directory";

export const SLOTS_PER_SCOPE = 3;
/** Checkout holds a position this long; matches the Stripe Checkout Session expiry. */
export const HOLD_MINUTES = 31;
export const PAST_DUE_GRACE_DAYS = 7;

export type Scope = { scopeType: SlotScopeType; scopeId: string };

/** Only the two key fields, so callers can pass richer objects (labels, paths) safely into queries. */
const key = (s: Scope): Scope => ({ scopeType: s.scopeType, scopeId: s.scopeId });

/** Slots that occupy a position: active (no end) or ending in the future (paid-through or checkout hold). */
function occupying(now = new Date()): Prisma.FeaturedSlotWhereInput {
  return { OR: [{ endsAt: null }, { endsAt: { gt: now } }] };
}

export function scopeLabel(s: Scope, names: { place?: string; category?: string } = {}) {
  switch (s.scopeType) {
    case "STATE":
      return "Statewide (home page and statewide lists)";
    case "CITY":
      return `Lawyers in ${names.place ?? s.scopeId}`;
    case "COUNTY":
      return `Lawyers in ${names.place ?? s.scopeId}`;
    case "CATEGORY":
      return `${names.category ?? s.scopeId}, statewide`;
    case "CATEGORY_CITY":
    case "CATEGORY_COUNTY":
      return `${names.category ?? s.scopeId.split(":")[0]} in ${names.place ?? s.scopeId.split(":")[1]}`;
  }
}

/** Human-readable label resolved from the DB. */
export async function describeScope(s: Scope) {
  const [cat, place] = s.scopeId.includes(":") ? s.scopeId.split(":") : s.scopeType === "CATEGORY" ? [s.scopeId, undefined] : [undefined, s.scopeId];
  const [c, p] = await Promise.all([
    cat ? prisma.category.findUnique({ where: { slug: cat }, select: { name: true } }) : null,
    place && place !== "idaho" ? prisma.region.findUnique({ where: { slug: place }, select: { name: true } }) : null,
  ]);
  return scopeLabel(s, { category: c?.name, place: p?.name });
}

/** URL of the page where a scope's featured block appears. */
export function scopePath(s: Scope) {
  switch (s.scopeType) {
    case "STATE":
      return "/";
    case "CITY":
    case "COUNTY":
      return `/lawyers/${s.scopeId}`;
    case "CATEGORY":
      return `/${s.scopeId}`;
    default: {
      const [cat, place] = s.scopeId.split(":");
      return `/${cat}/${place}`;
    }
  }
}

export async function freePosition(db: PrismaClient | Prisma.TransactionClient, s: Scope, now = new Date()): Promise<number | null> {
  const taken = await db.featuredSlot.findMany({ where: { ...key(s), ...occupying(now) }, select: { position: true } });
  for (let p = 1; p <= SLOTS_PER_SCOPE; p++) if (!taken.some((t) => t.position === p)) return p;
  return null;
}

export async function availability(s: Scope, now = new Date()) {
  const used = await prisma.featuredSlot.count({ where: { ...key(s), ...occupying(now) } });
  return { used, free: Math.max(0, SLOTS_PER_SCOPE - used) };
}

/**
 * Reserve a position for the length of a Checkout session. Serializable
 * transaction so two buyers can't take the same last position.
 */
export async function holdSlot(s: Scope, organizationId: string) {
  return prisma.$transaction(
    async (tx) => {
      const position = await freePosition(tx, s);
      if (position === null) return null;
      return tx.featuredSlot.create({ data: { ...key(s), position, organizationId, startsAt: new Date(), endsAt: new Date(Date.now() + HOLD_MINUTES * 60_000) } });
    },
    { isolationLevel: "Serializable" },
  );
}

/**
 * Featured listings for a page, rotated round-robin. `impressions` counts how
 * often a slot was shown in the lead position; the slot with the fewest leads
 * goes first, so over time every paid position gets the top spot equally.
 */
export async function getFeatured(s: Scope, { countImpression = true, now = new Date() } = {}): Promise<ListingSummary[]> {
  const slots = await prisma.featuredSlot.findMany({
    where: { ...key(s), ...occupying(now), subscriptionId: { not: null }, organization: { status: "PUBLISHED", featuredTier: "FEATURED" } },
    orderBy: [{ impressions: "asc" }, { position: "asc" }],
    include: { organization: { include: listingInclude } },
  });
  if (countImpression && slots.length) {
    await prisma.featuredSlot.update({ where: { id: slots[0].id }, data: { impressions: { increment: 1 } } });
  }
  return slots.flatMap((x) => (x.organization ? [x.organization] : []));
}

/** End all slots for a subscription and notify the first person waiting for each freed scope. */
export async function releaseSubscriptionSlots(db: PrismaClient, subscriptionId: string, at = new Date()) {
  const slots = await db.featuredSlot.findMany({ where: { subscriptionId, ...occupying(at) } });
  if (!slots.length) return [];
  await db.featuredSlot.updateMany({ where: { id: { in: slots.map((x) => x.id) } }, data: { endsAt: at } });
  const notified = [];
  for (const slot of slots) {
    const next = await db.featuredWaitlist.findFirst({ where: { scopeType: slot.scopeType, scopeId: slot.scopeId, notifiedAt: null }, orderBy: { createdAt: "asc" } });
    if (next) {
      await db.featuredWaitlist.update({ where: { id: next.id }, data: { notifiedAt: at } });
      notified.push(next);
    }
  }
  return notified;
}

/** The scopes a listing may buy: only pages it genuinely belongs on (its own city, county and categories). */
export async function scopeOptions(organizationId: string) {
  const org = await prisma.organization.findUnique({
    where: { id: organizationId },
    include: { region: { include: { parent: true } }, categories: { include: { category: true }, orderBy: { isPrimary: "desc" } } },
  });
  if (!org) return [];
  const city = org.region;
  const county = org.region?.parent;
  const opts: (Scope & { label: string; path: string })[] = [];
  const add = (s: Scope, label: string) => opts.push({ ...s, label, path: scopePath(s) });
  add({ scopeType: "STATE", scopeId: "idaho" }, "Statewide: home page and statewide lawyer lists");
  if (city) add({ scopeType: "CITY", scopeId: city.slug }, `Lawyers in ${city.name}`);
  if (county) add({ scopeType: "COUNTY", scopeId: county.slug }, `Lawyers in ${county.name}`);
  for (const { category } of org.categories) {
    add({ scopeType: "CATEGORY", scopeId: category.slug }, `${category.name}, statewide`);
    if (city) add({ scopeType: "CATEGORY_CITY", scopeId: `${category.slug}:${city.slug}` }, `${category.name} in ${city.name}`);
    if (county) add({ scopeType: "CATEGORY_COUNTY", scopeId: `${category.slug}:${county.slug}` }, `${category.name} in ${county.name}`);
  }
  return opts;
}
