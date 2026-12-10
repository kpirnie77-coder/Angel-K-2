"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { ListingStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/authz";
import { audit } from "@/lib/audit";
import { cleanWebsite, slugify, titleCaseName, toE164 } from "@/lib/normalize";
import { lookupCity } from "@/data/idaho-geography";
import { runCsvImport } from "@/lib/import/run";

const STATUSES = ["DRAFT", "PUBLISHED", "UNPUBLISHED", "DUPLICATE", "CLOSED"] as const;

export type FormState = { ok?: boolean; message?: string; errors?: Record<string, string>; values?: Record<string, string | string[]> };

/** Echo submitted values so React 19's post-action form reset doesn't wipe the user's input. */
function echo(fd: FormData): Record<string, string | string[]> {
  const out: Record<string, string | string[]> = {};
  for (const [k, v] of fd.entries()) {
    if (typeof v !== "string" || k.startsWith("$")) continue;
    out[k] = k === "categoryIds" ? [...((out[k] as string[]) ?? []), v] : v;
  }
  return out;
}

const optional = z.string().trim().transform((v) => v || null);

const ListingSchema = z.object({
  name: z.string().trim().min(2, "Enter the provider's name."),
  slug: z.string().trim().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use lowercase letters, numbers and single hyphens."),
  entityType: z.enum(["FIRM", "SOLO", "SERVICE", "COURT", "GOV", "NONPROFIT"]),
  status: z.enum(STATUSES),
  statusReason: optional,
  description: optional,
  website: optional,
  phone: optional,
  email: z.union([z.literal(""), z.email("Enter a valid email address.")]).transform((v) => v || null),
  addressLine1: optional,
  addressLine2: optional,
  city: z.string().trim().min(1, "Enter a city."),
  postalCode: z.union([z.literal(""), z.string().regex(/^\d{5}(-\d{4})?$/, "Use a 5-digit ZIP code.")]).transform((v) => v || null),
  categoryIds: z.array(z.string()),
  primaryCategoryId: optional,
});

function parseListing(fd: FormData) {
  return ListingSchema.safeParse({
    ...Object.fromEntries([...fd.entries()].filter(([k]) => k !== "categoryIds")),
    slug: String(fd.get("slug") || slugify(`${fd.get("name") ?? ""} ${fd.get("city") ?? ""}`)),
    categoryIds: fd.getAll("categoryIds").map(String),
  });
}

function zodErrors(err: z.ZodError) {
  const out: Record<string, string> = {};
  for (const i of err.issues) out[String(i.path[0])] ??= i.message;
  return out;
}

async function validateCommon(data: z.infer<typeof ListingSchema>, id?: string) {
  const errors: Record<string, string> = {};
  const city = lookupCity(data.city);
  if (!city && data.status === "PUBLISHED") errors.city = "This city isn't in the Idaho lookup, so the listing can't be published yet.";
  if (data.phone && !toE164(data.phone)) errors.phone = "Enter a 10-digit US phone number.";
  if (data.website && !cleanWebsite(data.website)) errors.website = "Enter a valid web address.";
  const clash = await prisma.organization.findFirst({ where: { slug: data.slug, ...(id ? { id: { not: id } } : {}) }, select: { id: true } });
  const clashA = await prisma.attorney.findFirst({ where: { slug: data.slug }, select: { id: true } });
  if (clash || clashA) errors.slug = "Another listing already uses this URL.";
  return { errors, city };
}

async function orgData(data: z.infer<typeof ListingSchema>, city: ReturnType<typeof lookupCity>) {
  const region = city ? await prisma.region.findFirst({ where: { type: "CITY", name: city.city } }) : null;
  return {
    name: titleCaseName(data.name),
    slug: data.slug,
    entityType: data.entityType,
    status: data.status,
    statusReason: data.statusReason,
    description: data.description,
    website: cleanWebsite(data.website),
    phone: toE164(data.phone),
    email: data.email?.toLowerCase() ?? null,
    addressLine1: data.addressLine1,
    addressLine2: data.addressLine2,
    city: city?.city ?? data.city,
    county: city?.county.name ?? "Unknown",
    postalCode: data.postalCode,
    regionId: region?.id ?? null,
  };
}

async function setCategories(orgId: string, ids: string[], primary: string | null) {
  await prisma.organizationCategory.deleteMany({ where: { organizationId: orgId, categoryId: { notIn: ids } } });
  for (const categoryId of ids) {
    await prisma.organizationCategory.upsert({
      where: { organizationId_categoryId: { organizationId: orgId, categoryId } },
      create: { organizationId: orgId, categoryId, isPrimary: categoryId === (primary ?? ids[0]) },
      update: { isPrimary: categoryId === (primary ?? ids[0]) },
    });
  }
}

export async function updateListing(id: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const user = await requireRole("EDITOR", "/admin/listings");
  const parsed = parseListing(fd);
  if (!parsed.success) return { errors: zodErrors(parsed.error), message: "Fix the highlighted fields.", values: echo(fd) };
  const { errors, city } = await validateCommon(parsed.data, id);
  if (Object.keys(errors).length) return { errors, message: "Fix the highlighted fields.", values: echo(fd) };

  const before = await prisma.organization.findUniqueOrThrow({ where: { id } });
  const data = await orgData(parsed.data, city);
  await prisma.$transaction(async (tx) => {
    await tx.organization.update({ where: { id }, data });
    if (before.slug !== data.slug) {
      // Slug changes always leave a permanent redirect behind.
      await tx.redirect.upsert({ where: { fromPath: `/listing/${before.slug}` }, create: { fromPath: `/listing/${before.slug}`, toPath: `/listing/${data.slug}` }, update: { toPath: `/listing/${data.slug}` } });
      await tx.redirect.updateMany({ where: { toPath: `/listing/${before.slug}` }, data: { toPath: `/listing/${data.slug}` } });
      // The new URL is live again, so it must not redirect anywhere (prevents loops when reverting a rename).
      await tx.redirect.deleteMany({ where: { fromPath: `/listing/${data.slug}` } });
    }
  });
  await setCategories(id, parsed.data.categoryIds, parsed.data.primaryCategoryId);
  await audit({ actorId: user.id, action: "listing.update", entityType: "Organization", entityId: id, before, after: data });
  revalidatePath(`/listing/${data.slug}`);
  return { ok: true, message: "Listing saved.", values: echo(fd) };
}

export async function createListing(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await requireRole("EDITOR", "/admin/listings/new");
  const parsed = parseListing(fd);
  const sourceUrl = String(fd.get("sourceUrl") ?? "").trim();
  const sourceName = String(fd.get("sourceName") ?? "").trim();
  const errors: Record<string, string> = parsed.success ? {} : zodErrors(parsed.error);
  if (!/^https?:\/\/\S+$/.test(sourceUrl)) errors.sourceUrl = "Every listing needs the web address you got this information from.";
  if (!sourceName) errors.sourceName = "Name the source, for example “Firm website”.";
  if (!parsed.success || Object.keys(errors).length) return { errors, message: "Fix the highlighted fields.", values: echo(fd) };
  const common = await validateCommon(parsed.data);
  if (Object.keys(common.errors).length) return { errors: common.errors, message: "Fix the highlighted fields.", values: echo(fd) };
  const data = await orgData(parsed.data, common.city);
  const org = await prisma.organization.create({
    data: { ...data, sourceRecords: { create: { sourceName, sourceType: "MANUAL", sourceUrl, payload: { enteredBy: user.email } as Prisma.InputJsonValue, retrievedAt: new Date() } } },
  });
  await setCategories(org.id, parsed.data.categoryIds, parsed.data.primaryCategoryId);
  await audit({ actorId: user.id, action: "listing.create", entityType: "Organization", entityId: org.id, after: data });
  redirect(`/admin/listings/${org.id}?created=1`);
}

export async function bulkSetStatus(fd: FormData) {
  const user = await requireRole("EDITOR", "/admin/listings");
  const ids = fd.getAll("ids").map(String);
  const status = String(fd.get("bulkStatus")) as ListingStatus;
  const back = String(fd.get("back") ?? "/admin/listings");
  if (!ids.length || !STATUSES.includes(status as (typeof STATUSES)[number])) redirect(`${back}${back.includes("?") ? "&" : "?"}msg=none`);
  // Publishing requires a known Idaho city.
  const where: Prisma.OrganizationWhereInput = { id: { in: ids }, ...(status === "PUBLISHED" ? { regionId: { not: null } } : {}) };
  const res = await prisma.organization.updateMany({ where, data: { status, statusReason: status === "PUBLISHED" ? null : undefined } });
  await audit({ actorId: user.id, action: `listing.bulk_status.${status}`, entityType: "Organization", entityId: ids.join(","), after: { status, updated: res.count } });
  revalidatePath("/", "layout");
  redirect(`${back}${back.includes("?") ? "&" : "?"}msg=${res.count}-${status}${res.count < ids.length ? `&skipped=${ids.length - res.count}` : ""}`);
}

export type ImportState = FormState & { result?: Awaited<ReturnType<typeof runCsvImport>> };

export async function importCsv(_prev: ImportState, fd: FormData): Promise<ImportState> {
  const user = await requireRole("ADMIN", "/admin/imports");
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) return { errors: { file: "Choose a CSV file to upload." }, message: "Fix the highlighted fields." };
  if (file.size > 10 * 1024 * 1024) return { errors: { file: "The file is larger than 10 MB. Split it into smaller files." }, message: "Fix the highlighted fields." };
  const result = await runCsvImport(prisma, await file.text(), { sourceName: `admin-upload:${file.name}`, actorId: user.id });
  revalidatePath("/", "layout");
  return { ok: true, message: `Import finished: ${result.created} created, ${result.updated} updated, ${result.skipped} skipped, ${result.heldUnpublished} held unpublished as non-legal.`, result };
}

// ───────────── Claims & removals (Phase 2) ─────────────

export async function decideClaim(fd: FormData) {
  const user = await requireRole("EDITOR", "/admin/claims");
  const id = String(fd.get("claimId"));
  const decision = String(fd.get("decision"));
  if (decision === "approve") {
    const { approveClaim } = await import("@/app/owner-actions");
    await approveClaim(id, user.id);
  } else {
    const claim = await prisma.claimRequest.update({ where: { id }, data: { status: "REJECTED", decidedAt: new Date() }, include: { user: true, organization: true } });
    await audit({ actorId: user.id, action: "claim.reject", entityType: "Organization", entityId: claim.organizationId, after: { claimId: id } });
    if (claim.user.email) {
      const { notify: sendEmail } = await import("@/lib/email");
      await sendEmail({ to: claim.user.email, subject: `About your claim for ${claim.organization.name}`, text: `We couldn't verify your claim for ${claim.organization.name}. Reply to this email with something that shows your connection to the practice (for example, an email from the firm's domain) and we'll take another look.` });
    }
  }
  revalidatePath("/admin/claims");
  redirect(`/admin/claims?msg=${decision === "approve" ? "approved" : "rejected"}`);
}

/** Undo an abusive removal within the 14-day window. */
export async function restoreRemoval(fd: FormData) {
  const user = await requireRole("ADMIN", "/admin/claims");
  const id = String(fd.get("removalId"));
  const r = await prisma.removalRequest.update({ where: { id }, data: { status: "REJECTED" } });
  await prisma.organization.update({ where: { id: r.organizationId }, data: { status: "PUBLISHED", statusReason: null } });
  await prisma.attorney.updateMany({ where: { organizationId: r.organizationId }, data: { status: "PUBLISHED" } });
  await audit({ actorId: user.id, action: "removal.restore", entityType: "Organization", entityId: r.organizationId, after: { removalId: id } });
  revalidatePath("/", "layout");
  redirect("/admin/claims?msg=restored");
}

export async function endSlot(fd: FormData) {
  const user = await requireRole("ADMIN", "/admin/subscriptions");
  const id = String(fd.get("slotId"));
  const slot = await prisma.featuredSlot.update({ where: { id }, data: { endsAt: new Date() } });
  if (slot.organizationId) {
    const { recomputeFeatured } = await import("@/lib/stripe-webhook");
    await recomputeFeatured(prisma, slot.organizationId);
  }
  await audit({ actorId: user.id, action: "slot.end", entityType: "FeaturedSlot", entityId: id, after: { scope: `${slot.scopeType}:${slot.scopeId}` } });
  // TODO(PHASE-5): prorated refund helper (>48h unavailability rule) and Stripe cancellation from here.
  revalidatePath("/", "layout");
  redirect("/admin/subscriptions?msg=ended");
}

/** Merge one listing of a possible-duplicate pair into the other (reversible). */
export async function mergeDuplicate(fd: FormData) {
  const user = await requireRole("EDITOR", "/admin/duplicates");
  const keepId = String(fd.get("keepId"));
  const dropId = String(fd.get("dropId"));
  const { mergeOrganizations, MergeError } = await import("@/lib/merge");
  try {
    await mergeOrganizations(prisma, keepId, dropId, user.id);
  } catch (e) {
    if (e instanceof MergeError) redirect(`/admin/duplicates?error=${encodeURIComponent(e.message)}`);
    throw e;
  }
  revalidatePath("/", "layout");
  redirect("/admin/duplicates?msg=merged");
}

/** Mark a pair as two different providers so it leaves the queue. */
export async function dismissDuplicate(fd: FormData) {
  const user = await requireRole("EDITOR", "/admin/duplicates");
  const id = String(fd.get("candidateId"));
  const c = await prisma.duplicateCandidate.update({ where: { id }, data: { status: "REJECTED", decidedAt: new Date(), decidedById: user.id } });
  await audit({ actorId: user.id, action: "duplicate.dismiss", entityType: "Organization", entityId: c.bId, after: { otherId: c.aId, score: c.score } });
  revalidatePath("/admin/duplicates");
  redirect("/admin/duplicates?msg=dismissed");
}

/** Undo a merge: the listing comes back with everything that was moved off it. */
export async function unmergeListing(fd: FormData) {
  const user = await requireRole("EDITOR", "/admin/duplicates");
  const id = String(fd.get("listingId"));
  const { unmergeOrganization, MergeError } = await import("@/lib/merge");
  try {
    await unmergeOrganization(prisma, id, user.id);
  } catch (e) {
    if (e instanceof MergeError) redirect(`/admin/duplicates?error=${encodeURIComponent(e.message)}`);
    throw e;
  }
  revalidatePath("/", "layout");
  redirect("/admin/duplicates?msg=unmerged");
}
