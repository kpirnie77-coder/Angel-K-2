"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { SlotScopeType } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/authz";
import { audit } from "@/lib/audit";
import { notify as sendEmail } from "@/lib/email";
import { availability, scopeOptions } from "@/lib/featured";
import { cleanWebsite, domainOf, slugify, titleCaseName, toE164 } from "@/lib/normalize";
import { lookupCity } from "@/data/idaho-geography";
import { siteUrl } from "@/lib/utils";
import { inspectImage, LOGO_MAX_BYTES } from "@/lib/images/inspect";
import { removeLogo, storeLogo } from "@/lib/images/logo";
import { OWNER_LICENSE_PREFIX } from "@/lib/images/auto-logo";

export type ActionState = { ok?: boolean; message?: string; errors?: Record<string, string>; values?: Record<string, string> };

const FREE_MAIL = new Set(["gmail.com", "yahoo.com", "outlook.com", "hotmail.com", "aol.com", "icloud.com", "live.com", "msn.com", "comcast.net", "proton.me", "protonmail.com"]);

function values(fd: FormData) {
  return Object.fromEntries([...fd.entries()].filter(([k, v]) => typeof v === "string" && !k.startsWith("$")) as [string, string][]);
}

/** Approve a claim: mark the listing claimed and give the user the owner role. Shared with the admin queue. */
export async function approveClaim(claimId: string, actorId: string | null) {
  const claim = await prisma.claimRequest.findUniqueOrThrow({ where: { id: claimId }, include: { user: true, organization: true } });
  await prisma.$transaction([
    prisma.claimRequest.update({ where: { id: claimId }, data: { status: "APPROVED", decidedAt: new Date() } }),
    prisma.claimRequest.updateMany({ where: { organizationId: claim.organizationId, id: { not: claimId }, status: "PENDING" }, data: { status: "REJECTED", decidedAt: new Date() } }),
    prisma.organization.update({ where: { id: claim.organizationId }, data: { isClaimed: true, claimedByUserId: claim.userId, isVerified: true, verifiedAt: new Date() } }),
    ...(claim.user.role === "VISITOR" ? [prisma.user.update({ where: { id: claim.userId }, data: { role: "OWNER" } })] : []),
  ]);
  await audit({ actorId, action: "claim.approve", entityType: "Organization", entityId: claim.organizationId, after: { userId: claim.userId, claimId } });
  if (claim.user.email) {
    await sendEmail({
      to: claim.user.email,
      subject: `You now manage ${claim.organization.name} on IdahoLegal.org`,
      text: `Your claim for ${claim.organization.name} is approved. Manage the listing and featured placement from your dashboard: ${siteUrl("/dashboard")}`,
    });
  }
}

export async function claimListing(organizationId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireUser(`/claim/${organizationId}`);
  const org = await prisma.organization.findUnique({ where: { id: organizationId } });
  if (!org || org.status !== "PUBLISHED") return { message: "This listing can't be claimed right now." };
  if (org.isClaimed) return { message: "This listing has already been claimed. If you think that's wrong, contact us." };

  const roleAtFirm = String(fd.get("roleAtFirm") ?? "").trim();
  const barNumber = String(fd.get("barNumber") ?? "").trim();
  const authorized = fd.get("authorized") === "on";
  const errors: Record<string, string> = {};
  if (!roleAtFirm) errors.roleAtFirm = "Tell us your role, for example “Partner” or “Office manager”.";
  if (barNumber && !/^\d{1,6}$/.test(barNumber)) errors.barNumber = "Idaho bar numbers are digits only.";
  if (!authorized) errors.authorized = "Confirm that you are authorized to manage this listing.";
  if (Object.keys(errors).length) return { errors, message: "Fix the highlighted fields.", values: values(fd) };

  const existing = await prisma.claimRequest.findFirst({ where: { organizationId, userId: user.id, status: "PENDING" } });
  const claim = existing ?? (await prisma.claimRequest.create({ data: { organizationId, userId: user.id, roleAtFirm, barNumber: barNumber || null } }));
  await audit({ actorId: user.id, action: "claim.request", entityType: "Organization", entityId: organizationId, after: { claimId: claim.id } });

  // Signing in proved the email address. If it's on the firm's own website domain, that proves the affiliation too.
  const emailDomain = user.email?.split("@")[1]?.toLowerCase();
  const siteDomain = domainOf(org.website);
  if (emailDomain && siteDomain && !FREE_MAIL.has(emailDomain) && (emailDomain === siteDomain || emailDomain.endsWith(`.${siteDomain}`))) {
    await approveClaim(claim.id, null);
    redirect("/dashboard?claimed=1");
  }
  // No auto-approve on a bar-number match: bar numbers are public, so a match proves nothing about
  // who is claiming. Admin → Claims shows whether the number matches a verified attorney at the firm.
  return { ok: true, message: "Thanks. We'll review your claim and email you, usually within two business days." };
}

export async function requestRemoval(organizationId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireUser(`/claim/${organizationId}?action=remove`);
  const org = await prisma.organization.findUnique({ where: { id: organizationId } });
  if (!org) return { message: "We couldn't find that listing." };
  const requesterName = String(fd.get("requesterName") ?? "").trim();
  const reason = String(fd.get("reason") ?? "").trim();
  const errors: Record<string, string> = {};
  if (!requesterName) errors.requesterName = "Enter your name.";
  if (fd.get("authorized") !== "on") errors.authorized = "Confirm that you are the provider or are authorized to act for them.";
  if (Object.keys(errors).length) return { errors, message: "Fix the highlighted fields.", values: values(fd) };

  const before = { status: org.status };
  // Honored immediately and without argument. Admins have a 14-day window to restore an abusive request before the purge.
  await prisma.$transaction([
    prisma.organization.update({ where: { id: organizationId }, data: { status: "UNPUBLISHED", statusReason: `Removal requested by ${requesterName} (${user.email})` } }),
    prisma.removalRequest.create({ data: { organizationId, requesterName, requesterEmail: user.email ?? "", reason: reason || null, purgeAfter: new Date(Date.now() + 14 * 864e5) } }),
    prisma.attorney.updateMany({ where: { organizationId }, data: { status: "UNPUBLISHED" } }),
  ]);
  await audit({ actorId: user.id, action: "removal.request", entityType: "Organization", entityId: organizationId, before, after: { status: "UNPUBLISHED" } });
  // /api/cron/purge-removals deletes it after purgeAfter and writes the Suppression row (lib/purge.ts).
  revalidatePath(`/listing/${org.slug}`);
  return { ok: true, message: "Done. The listing is no longer shown on IdahoLegal.org, and it will be permanently deleted in 14 days. Future imports won't add it back." };
}

export async function joinWaitlist(fd: FormData) {
  const user = await requireUser("/advertise");
  const organizationId = String(fd.get("organizationId") ?? "");
  const [scopeType, scopeId] = String(fd.get("scope") ?? "").split("|") as [SlotScopeType, string];
  const org = await prisma.organization.findUnique({ where: { id: organizationId } });
  if (!org || org.claimedByUserId !== user.id) redirect("/advertise?error=not-owner#buy");
  if (!(await scopeOptions(organizationId)).some((o) => o.scopeType === scopeType && o.scopeId === scopeId)) redirect("/advertise?error=scope#buy");
  if ((await availability({ scopeType, scopeId })).free > 0) redirect("/advertise?error=not-full#buy");
  await prisma.featuredWaitlist.upsert({
    where: { organizationId_scopeType_scopeId: { organizationId, scopeType, scopeId } },
    create: { organizationId, scopeType, scopeId, email: user.email ?? "" },
    update: { email: user.email ?? "", notifiedAt: null },
  });
  redirect("/dashboard?waitlisted=1");
}

export async function submitListing(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireUser("/dashboard");
  const v = values(fd);
  const errors: Record<string, string> = {};
  const name = (v.name ?? "").trim();
  const city = lookupCity(v.city ?? "");
  const website = cleanWebsite(v.website);
  const phone = toE164(v.phone);
  if (name.length < 2) errors.name = "Enter the firm or business name.";
  if (!city) errors.city = "Enter an Idaho city, for example Boise or Idaho Falls.";
  if (!website) errors.website = "Enter your website. We use it as the source for this listing.";
  if (v.phone && !phone) errors.phone = "Enter a 10-digit US phone number.";
  if (!v.categoryId) errors.categoryId = "Choose the main practice area or service.";
  if (Object.keys(errors).length) return { errors, message: "Fix the highlighted fields.", values: v };

  const region = await prisma.region.findFirst({ where: { type: "CITY", name: city!.city } });
  let slug = slugify(`${name} ${city!.city}`);
  for (let i = 2; (await prisma.organization.findUnique({ where: { slug } })) || (await prisma.attorney.findUnique({ where: { slug } })); i++) slug = `${slugify(`${name} ${city!.city}`)}-${i}`;
  const org = await prisma.organization.create({
    data: {
      slug,
      name: titleCaseName(name),
      entityType: v.entityType === "SERVICE" ? "SERVICE" : v.entityType === "SOLO" ? "SOLO" : "FIRM",
      website,
      phone,
      addressLine1: v.addressLine1 || null,
      city: city!.city,
      county: city!.county.name,
      postalCode: v.postalCode || null,
      regionId: region?.id,
      status: "DRAFT",
      statusReason: "Submitted by provider; awaiting review",
      isClaimed: true,
      claimedByUserId: user.id,
      categories: { create: { categoryId: v.categoryId, isPrimary: true } },
      sourceRecords: { create: { sourceName: "Submitted by provider", sourceType: "USER_SUBMITTED", sourceUrl: website!, payload: { submittedBy: user.email }, retrievedAt: new Date() } },
    },
  });
  if (user.role === "VISITOR") await prisma.user.update({ where: { id: user.id }, data: { role: "OWNER" } });
  await audit({ actorId: user.id, action: "listing.submit", entityType: "Organization", entityId: org.id });
  return { ok: true, message: "Thanks. Your listing is waiting for review, and we'll email you when it's published." };
}

/** An owner proposes changes to their listing; an editor reviews them in Admin → Claims & requests. */
export async function requestEdit(organizationId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireUser("/dashboard");
  const v = values(fd);
  const org = await prisma.organization.findUnique({ where: { id: organizationId } });
  if (!org || org.claimedByUserId !== user.id) return { message: "You can only suggest changes to listings you manage.", values: v };
  const { diffEdit } = await import("@/lib/edit-requests");
  const { errors, changes } = diffEdit(org, v);
  if (Object.keys(errors).length) return { errors, message: "Fix the highlighted fields.", values: v };
  if (!Object.keys(changes).length) return { message: "Nothing changed. Edit a field before sending.", values: v };
  const note = (v.note ?? "").trim().slice(0, 1000) || null;
  await prisma.editRequest.create({ data: { organizationId, userId: user.id, changes, note } });
  await audit({ actorId: user.id, action: "listing.edit-request", entityType: "Organization", entityId: organizationId, after: { fields: Object.keys(changes) } });
  const admin = (process.env.ADMIN_EMAILS ?? "").split(",")[0]?.trim();
  if (admin) await sendEmail({ to: admin, subject: `Edit request: ${org.name}`, text: `${user.email} asked to change ${Object.keys(changes).join(", ")} on ${org.name}.\nReview: ${siteUrl("/admin/claims")}` });
  return { ok: true, message: "Thanks. Your changes are waiting for review, and we'll email you when they're live.", values: v };
}

const logoBack = (msg: string, ok: boolean): never => redirect(`/dashboard?logo=${encodeURIComponent(msg)}&ok=${ok ? 1 : 0}#listings-h`);

/** An owner uploads their firm's logo or their own headshot for a listing they manage. Shown at once; editors can remove it. */
export async function uploadOwnerLogo(organizationId: string, fd: FormData) {
  const user = await requireUser("/dashboard");
  const org = await prisma.organization.findUnique({ where: { id: organizationId }, select: { claimedByUserId: true, slug: true } });
  if (!org || org.claimedByUserId !== user.id) logoBack("You can only change the image on a listing you manage.", false);
  if (fd.get("logo-rights") !== "on") logoBack("Confirm that this is your firm's logo or your own photo.", false);
  const file = fd.get("logo-file");
  if (!(file instanceof File) || !file.size) logoBack("Choose an image file to upload.", false);
  if ((file as File).size > LOGO_MAX_BYTES) logoBack("That file is larger than 1.5 MB. Choose a smaller image.", false);
  let msg = "";
  try {
    const bytes = new Uint8Array(await (file as File).arrayBuffer());
    const info = inspectImage(bytes);
    if (info?.type === "gif") msg = "Use a PNG, JPEG or WebP image.";
    else {
      const r = await storeLogo(prisma, organizationId, bytes, { sourceUrl: null, licenseNote: `${OWNER_LICENSE_PREFIX}.`, actorId: user.id });
      msg = r.ok ? "" : r.error;
    }
  } catch (e) {
    msg = e instanceof Error ? e.message : String(e);
  }
  if (msg) logoBack(msg, false);
  await prisma.organization.update({ where: { id: organizationId }, data: { logoCheckedAt: new Date(), logoCheckNote: "Uploaded by the owner" } });
  revalidatePath(`/listing/${org!.slug}`);
  revalidatePath("/", "layout");
  logoBack("Your image is saved and now shows on your listing.", true);
}

export async function removeOwnerLogo(organizationId: string) {
  const user = await requireUser("/dashboard");
  const org = await prisma.organization.findUnique({ where: { id: organizationId }, select: { claimedByUserId: true, slug: true } });
  if (!org || org.claimedByUserId !== user.id) logoBack("You can only change the image on a listing you manage.", false);
  await removeLogo(prisma, organizationId, user.id);
  await prisma.organization.update({ where: { id: organizationId }, data: { logoCheckedAt: new Date(), logoCheckNote: "Removed by the owner" } });
  revalidatePath(`/listing/${org!.slug}`);
  revalidatePath("/", "layout");
  logoBack("Image removed. Your listing shows your initials instead.", true);
}
