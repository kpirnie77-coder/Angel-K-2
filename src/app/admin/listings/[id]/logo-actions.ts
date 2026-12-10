"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/authz";
import { approveWebsiteLogo, checkLogoCandidates, removeLogo, storeLogo } from "@/lib/images/logo";
import { r2Configured } from "@/lib/images/r2";

const back = (id: string, msg: string, ok = true): never => redirect(`/admin/listings/${id}?logo=${encodeURIComponent(msg)}&ok=${ok ? 1 : 0}#logo-h`);

async function refresh(id: string) {
  const o = await prisma.organization.findUnique({ where: { id }, select: { slug: true } });
  if (o) revalidatePath(`/listing/${o.slug}`);
  revalidatePath("/", "layout");
}

export async function checkLogos(fd: FormData) {
  await requireRole("EDITOR", "/admin/listings");
  const id = String(fd.get("listingId"));
  const r = await checkLogoCandidates(prisma, id, { minDelayMs: 0 });
  if (r.status === "none") back(id, "No logo candidates on file. Read the firm website first.", false);
  const good = r.checks.filter((c) => c.ok).length;
  back(id, `Checked ${r.checks.length} image${r.checks.length === 1 ? "" : "s"} from the website: ${good} can be used.`);
}

export async function useWebsiteLogo(fd: FormData) {
  const user = await requireRole("EDITOR", "/admin/listings");
  const id = String(fd.get("listingId"));
  if (!r2Configured()) back(id, "Image storage (Cloudflare R2) isn't set up yet, so logos can't be saved. See Settings.", false);
  let msg = "";
  try {
    const r = await approveWebsiteLogo(prisma, id, String(fd.get("url")), user.id);
    msg = r.ok ? "" : r.error;
  } catch (e) {
    msg = e instanceof Error ? e.message : String(e);
  }
  if (msg) back(id, msg, false);
  await refresh(id);
  back(id, "Logo saved and now shown on the listing.");
}

export async function uploadLogo(fd: FormData) {
  const user = await requireRole("EDITOR", "/admin/listings");
  const id = String(fd.get("listingId"));
  const file = fd.get("logo-file");
  if (fd.get("logo-permission") !== "on") back(id, "Confirm that the firm gave you this logo to use.", false);
  if (!(file instanceof File) || !file.size) back(id, "Choose an image file to upload.", false);
  if (!r2Configured()) back(id, "Image storage (Cloudflare R2) isn't set up yet, so logos can't be saved. See Settings.", false);
  let msg = "";
  try {
    const bytes = new Uint8Array(await (file as File).arrayBuffer());
    const r = await storeLogo(prisma, id, bytes, { sourceUrl: null, licenseNote: "Logo supplied by the firm for use on IdahoLegal.org.", actorId: user.id });
    msg = r.ok ? "" : r.error;
  } catch (e) {
    msg = e instanceof Error ? e.message : String(e);
  }
  if (msg) back(id, msg, false);
  await refresh(id);
  back(id, "Logo uploaded and now shown on the listing.");
}

export async function deleteLogo(fd: FormData) {
  const user = await requireRole("EDITOR", "/admin/listings");
  const id = String(fd.get("listingId"));
  await removeLogo(prisma, id, user.id);
  await refresh(id);
  back(id, "Logo removed. The listing shows initials instead.");
}
