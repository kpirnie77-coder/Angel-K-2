"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { ListingStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/authz";
import { audit } from "@/lib/audit";
import type { ActionState } from "@/components/action-form";
import { cleanWebsite, slugify, titleCaseName, toE164 } from "@/lib/normalize";
import { lookupCity } from "@/data/idaho-geography";
import { commitPreview, previewCsvImport } from "@/lib/import/run";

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

export type ImportState = FormState & { result?: Awaited<ReturnType<typeof previewCsvImport>> };

/** Step 1: upload and dry-run. Nothing is saved except the preview job holding the file. */
export async function previewCsv(_prev: ImportState, fd: FormData): Promise<ImportState> {
  const user = await requireRole("ADMIN", "/admin/imports");
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) return { errors: { file: "Choose a CSV file to upload." }, message: "Fix the highlighted fields." };
  if (file.size > 10 * 1024 * 1024) return { errors: { file: "The file is larger than 10 MB. Split it into smaller files." }, message: "Fix the highlighted fields." };
  const result = await previewCsvImport(prisma, await file.text(), { sourceName: `admin-upload:${file.name}`, actorId: user.id });
  return {
    ok: true,
    message: `Preview ready: ${result.created} new, ${result.updated} updated, ${result.skipped} skipped, ${result.heldUnpublished} held unpublished, ${result.duplicatePairsQueued} possible duplicates. Nothing has been saved yet.`,
    result,
  };
}

/** Step 2: run the previewed file for real. */
export async function commitImport(fd: FormData) {
  const user = await requireRole("ADMIN", "/admin/imports");
  const r = await commitPreview(prisma, String(fd.get("jobId")), user.id);
  revalidatePath("/", "layout");
  redirect(`/admin/imports?msg=imported&n=${r.created}&u=${r.updated}`);
}

export async function discardPreview(fd: FormData) {
  await requireRole("ADMIN", "/admin/imports");
  await prisma.ingestJob.deleteMany({ where: { id: String(fd.get("jobId")), status: "PREVIEW" } });
  redirect("/admin/imports?msg=discarded");
}

export async function rollbackImport(fd: FormData) {
  const user = await requireRole("ADMIN", "/admin/imports");
  const { rollbackJob } = await import("@/lib/import/rollback");
  const r = await rollbackJob(prisma, String(fd.get("jobId")), user.id);
  revalidatePath("/", "layout");
  redirect(`/admin/imports?msg=rolledback&d=${r.deleted}&u=${r.restored}&k=${r.kept.length}`);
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
  // The subscription keeps running; if it goes > 48 h without a position this period, lib/refunds.ts refunds that share automatically.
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

// ───────────── Enrichment (Phase 3) ─────────────

const flat = (fd: FormData) => Object.fromEntries([...fd.entries()].filter(([k, v]) => typeof v === "string" && !k.startsWith("$")).map(([k, v]) => [k, String(v)]));

function back(id: string, msg: string) {
  redirect(`/admin/listings/${id}?msg=${encodeURIComponent(msg)}#data-h`);
}

/** Read the firm's own website now (robots.txt and the 90-day cache still apply unless forced). */
export async function refreshFromWebsite(fd: FormData) {
  await requireRole("EDITOR", "/admin/listings");
  const id = String(fd.get("listingId"));
  const { enrichFromWebsite } = await import("@/lib/enrich/firm-website");
  const r = await enrichFromWebsite(prisma, id, { force: true, minDelayMs: 0 });
  revalidatePath("/", "layout");
  back(id, r.status === "updated" ? `Website read. ${r.addedCategories?.length ? `Added: ${r.addedCategories.join(", ")}.` : "No new practice areas found."}` : `Website not read: ${r.reason ?? "already read in the last 90 days"}.`);
}

export async function matchThirdParty(fd: FormData) {
  await requireRole("EDITOR", "/admin/listings");
  const id = String(fd.get("listingId"));
  const which = String(fd.get("provider"));
  const r = which === "google" ? await (await import("@/lib/enrich/places")).matchPlace(prisma, id) : await (await import("@/lib/enrich/yelp")).matchYelp(prisma, id);
  const name = which === "google" ? "Google" : "Yelp";
  back(id, r.status === "matched" ? `Matched on ${name}.` : r.status === "no-match" ? `No confident match on ${name}.` : `${name} not checked: ${r.reason}.`);
}

export async function addExternalProfile(listingId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireRole("EDITOR", "/admin/listings");
  const { validateProfileUrl } = await import("@/lib/enrich/link-only");
  const sourceName = String(fd.get("sourceName") ?? "");
  const url = String(fd.get("url") ?? "").trim();
  const err = validateProfileUrl(sourceName, url);
  if (err) return { message: "Fix the highlighted field.", errors: { [sourceName ? "url" : "sourceName"]: err }, values: flat(fd) };
  await prisma.externalProfile.upsert({
    where: { organizationId_sourceName: { organizationId: listingId, sourceName } },
    create: { organizationId: listingId, sourceName, url, kind: "link-only" },
    update: { url },
  });
  await audit({ actorId: user.id, action: "listing.profile-link", entityType: "Organization", entityId: listingId, after: { sourceName, url } });
  revalidatePath("/", "layout");
  return { ok: true, message: `${sourceName} link saved.` };
}

export async function removeExternalProfile(fd: FormData) {
  const user = await requireRole("EDITOR", "/admin/listings");
  const p = await prisma.externalProfile.delete({ where: { id: String(fd.get("profileId")) } });
  await audit({ actorId: user.id, action: "listing.profile-unlink", entityType: "Organization", entityId: p.organizationId, after: { sourceName: p.sourceName } });
  revalidatePath("/", "layout");
  back(p.organizationId, `${p.sourceName} link removed.`);
}

export async function addAttorney(listingId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireRole("EDITOR", "/admin/listings");
  const fullName = titleCaseName(String(fd.get("fullName") ?? "").trim());
  if (!fullName) return { message: "Fix the highlighted field.", errors: { fullName: "Enter the attorney's full name." }, values: flat(fd) };
  const org = await prisma.organization.findUniqueOrThrow({ where: { id: listingId } });
  let slug = slugify(`${fullName} ${org.city}`);
  for (let i = 2; (await prisma.attorney.findUnique({ where: { slug } })) || (await prisma.organization.findUnique({ where: { slug } })); i++) slug = `${slugify(`${fullName} ${org.city}`)}-${i}`;
  const [firstName, ...rest] = fullName.split(" ");
  // Shown on the site only once the Idaho State Bar check is recorded.
  const a = await prisma.attorney.create({ data: { slug, fullName, firstName, lastName: rest.at(-1) ?? null, organizationId: listingId, status: "DRAFT" } });
  await audit({ actorId: user.id, action: "attorney.create", entityType: "Attorney", entityId: a.id, after: { organizationId: listingId } });
  return { ok: true, message: `${fullName} added. Record the Idaho State Bar check to publish their profile.` };
}

export async function recordBarCheckAction(attorneyId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireRole("EDITOR", "/admin/listings");
  const barNumber = String(fd.get("barNumber") ?? "").trim();
  const status = String(fd.get("barStatus") ?? "");
  const yearRaw = String(fd.get("admissionYear") ?? "").trim();
  const errors: Record<string, string> = {};
  if (!/^\d{1,6}$/.test(barNumber)) errors[`barNumber-${attorneyId}`] = "Enter the bar number exactly as the roster shows it (digits only).";
  if (!["ACTIVE", "INACTIVE", "SUSPENDED"].includes(status)) errors[`barStatus-${attorneyId}`] = "Choose the status the roster shows.";
  const year = yearRaw ? Number(yearRaw) : null;
  if (yearRaw && (!Number.isInteger(year) || year! < 1900 || year! > new Date().getFullYear())) errors[`admissionYear-${attorneyId}`] = "Enter a four-digit year, or leave it blank.";
  if (Object.keys(errors).length) return { message: "Fix the highlighted fields.", errors, values: flat(fd) };
  const { recordBarCheck } = await import("@/lib/enrich/isb");
  await recordBarCheck(prisma, attorneyId, { barNumber, status: status as "ACTIVE", admissionYear: year, actorId: user.id });
  // Only attorneys the roster lists as active are shown on the site.
  const a = await prisma.attorney.update({ where: { id: attorneyId }, data: { status: status === "ACTIVE" ? "PUBLISHED" : "UNPUBLISHED" }, include: { organization: true } });
  revalidatePath("/", "layout");
  return { ok: true, message: `Bar check saved for ${a.fullName}: ${status.toLowerCase()}.${status === "ACTIVE" ? " Their profile is now public." : " Their profile is hidden."}` };
}

/** Approve or reject an owner's edit request. Approved changes are applied and sourced to the owner. */
export async function decideEdit(fd: FormData) {
  const user = await requireRole("EDITOR", "/admin/claims");
  const id = String(fd.get("editId"));
  const approve = fd.get("decision") === "approve";
  const req = await prisma.editRequest.findUniqueOrThrow({ where: { id }, include: { organization: true, user: true } });
  if (req.status !== "PENDING") redirect("/admin/claims?msg=edit-done");
  if (approve) {
    const { Prisma } = await import("@prisma/client");
    const c = req.changes as Record<string, string | null>;
    const data: Prisma.OrganizationUpdateInput = {};
    for (const [k, v] of Object.entries(c)) {
      if (k === "hoursText") data.hours = v ? { text: v } : Prisma.DbNull;
      else (data as Record<string, unknown>)[k] = v;
    }
    await prisma.$transaction([
      prisma.organization.update({ where: { id: req.organizationId }, data }),
      prisma.sourceRecord.create({
        data: {
          organizationId: req.organizationId,
          sourceName: "Provided by the listing's owner",
          sourceType: "USER_SUBMITTED",
          sourceUrl: (c.website ?? req.organization.website) || `${process.env.NEXT_PUBLIC_SITE_URL ?? ""}/listing/${req.organization.slug}`,
          payload: { editRequestId: id, fields: Object.keys(c) },
          retrievedAt: new Date(),
        },
      }),
      prisma.editRequest.update({ where: { id }, data: { status: "APPROVED", decidedAt: new Date(), decidedById: user.id } }),
    ]);
  } else {
    await prisma.editRequest.update({ where: { id }, data: { status: "REJECTED", decidedAt: new Date(), decidedById: user.id } });
  }
  await audit({ actorId: user.id, action: approve ? "listing.edit-approve" : "listing.edit-reject", entityType: "Organization", entityId: req.organizationId, before: approve ? { fields: Object.keys(req.changes as object) } : undefined, after: req.changes });
  if (req.user.email) {
    const { notify } = await import("@/lib/email");
    await notify({
      to: req.user.email,
      subject: `Your changes to ${req.organization.name}`,
      text: approve ? `Your changes to ${req.organization.name} are now live on IdahoLegal.org.` : `We couldn't apply your requested changes to ${req.organization.name}. Reply to this email if you'd like to tell us more, for example a link to your website that shows the new details.`,
    });
  }
  revalidatePath("/", "layout");
  redirect(`/admin/claims?msg=${approve ? "edit-approved" : "edit-rejected"}`);
}

// ───────────── Held import rows ─────────────

/** Publish the next batch of held import rows that pass the checks in lib/import/held.ts. */
export async function publishHeldListings() {
  const user = await requireRole("ADMIN", "/admin/imports/held");
  const { publishHeld } = await import("@/lib/import/held");
  const r = await publishHeld(prisma, user.id);
  revalidatePath("/", "layout");
  redirect(`/admin/imports/held?msg=published&n=${r.published}&r=${r.remaining}`);
}

export async function applyResearchedPracticeAreas() {
  const user = await requireRole("ADMIN", "/admin/imports/practice-areas");
  const { applyResearchedAreas } = await import("@/lib/import/research");
  const r = await applyResearchedAreas(prisma, user.id);
  revalidatePath("/", "layout");
  redirect(`/admin/imports/practice-areas?msg=added&n=${r.updated}`);
}

export async function pullWebsiteLogos() {
  const user = await requireRole("ADMIN", "/admin/imports/logos");
  const { autoLogoBatch } = await import("@/lib/images/auto-logo");
  const r = await autoLogoBatch(prisma, { limit: 50, concurrency: 8, actorId: user.id });
  revalidatePath("/", "layout");
  redirect(`/admin/imports/logos?msg=pulled&sites=${r.sites}&added=${r.added}&none=${r.none}#result`);
}

export async function removeListingLogo(fd: FormData) {
  const user = await requireRole("EDITOR", "/admin/imports/logos");
  const ids = [...fd.getAll("listingId"), ...fd.getAll("group").flatMap((g) => String(g).split(","))].map(String).filter(Boolean);
  const page = Number(fd.get("page")) || 1;
  const { removeLogo } = await import("@/lib/images/logo");
  for (const id of ids) {
    await removeLogo(prisma, id, user.id);
    // Keep logoCheckedAt so the automatic pass never puts it back.
    await prisma.organization.update({ where: { id }, data: { logoCheckedAt: new Date(), logoCheckNote: "Logo removed by an editor" } });
  }
  revalidatePath("/", "layout");
  redirect(`/admin/imports/logos?msg=removed&n=${ids.length}&page=${page}#gallery-h`);
}
