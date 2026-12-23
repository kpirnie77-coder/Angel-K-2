import type { PrismaClient, Prisma } from "@prisma/client";
import { politeFetch, type Fetcher } from "@/lib/enrich/http";
import { WEBSITE_SOURCE } from "@/lib/enrich/firm-website";
import { inspectImage, logoProblem, MIME } from "./inspect";
import { contentHash, type putObject } from "./r2";
import { storeImage } from "./store";

/**
 * Logos (spec §6): prefer the firm's own logo; reject anything under 200×200,
 * animated or not a real image. Stock photos and watermarks can't be detected
 * reliably, so a person approves every logo here before it is copied to storage and shown.
 * The automatic pass in ./auto-logo.ts lists what it adds for editors to review.
 */
const PREFERENCE = ["schema.org logo", "apple-touch-icon", "icon", "og:image"];
const MAX_CANDIDATES = 4;

export type LogoCheck = { url: string; from: string; ok: boolean; problem: string | null; width?: number; height?: number; type?: string };

/** Fetch the logo candidates found on the firm's website and check each one. Results are kept with the website source. */
export async function checkLogoCandidates(db: PrismaClient, organizationId: string, opts: { fetcher?: Fetcher; minDelayMs?: number } = {}) {
  const src = await db.sourceRecord.findFirst({ where: { organizationId, sourceName: WEBSITE_SOURCE }, orderBy: { retrievedAt: "desc" } });
  const payload = (src?.payload ?? {}) as { logoCandidates?: { url: string; from: string }[]; logoChecks?: LogoCheck[] };
  const candidates = [...new Map((payload.logoCandidates ?? []).map((c) => [c.url, c])).values()]
    .sort((a, b) => PREFERENCE.indexOf(a.from) - PREFERENCE.indexOf(b.from))
    .slice(0, MAX_CANDIDATES);
  if (!src || !candidates.length) return { status: "none" as const, checks: [] as LogoCheck[] };
  const checks: LogoCheck[] = [];
  for (const c of candidates) {
    const r = await politeFetch(c.url, { fetcher: opts.fetcher, minDelayMs: opts.minDelayMs, accept: "image/png,image/jpeg,image/webp,image/gif", binary: true });
    if (!r.ok || !r.bytes) {
      checks.push({ ...c, ok: false, problem: `Couldn't download it (${r.ok ? "empty file" : r.reason}).` });
      continue;
    }
    const info = inspectImage(r.bytes);
    const problem = logoProblem(r.bytes);
    checks.push({ ...c, ok: !problem, problem, width: info?.width, height: info?.height, type: info?.type });
  }
  await db.sourceRecord.update({ where: { id: src.id }, data: { payload: { ...payload, logoChecks: checks } as unknown as Prisma.InputJsonValue } });
  return { status: "checked" as const, checks };
}

/** Copy an approved image to R2 and make it the listing's logo. */
export async function storeLogo(
  db: PrismaClient,
  organizationId: string,
  bytes: Uint8Array,
  meta: { sourceUrl: string | null; licenseNote: string; actorId: string },
  upload: typeof putObject = storeImage,
) {
  const problem = logoProblem(bytes);
  if (problem) return { ok: false as const, error: problem };
  const info = inspectImage(bytes)!;
  const key = `logos/${organizationId}/${contentHash(bytes)}.${info.type === "jpeg" ? "jpg" : info.type}`;
  const url = await upload(key, bytes, MIME[info.type]);
  const before = await db.organization.findUniqueOrThrow({ where: { id: organizationId }, select: { logoUrl: true } });
  await db.organization.update({ where: { id: organizationId }, data: { logoUrl: url, imageSourceUrl: meta.sourceUrl, imageLicenseNote: meta.licenseNote } });
  await db.auditLog.create({ data: { actorId: meta.actorId, action: "listing.logo.set", entityType: "Organization", entityId: organizationId, before: { logoUrl: before.logoUrl }, after: { logoUrl: url, sourceUrl: meta.sourceUrl, width: info.width, height: info.height } } });
  return { ok: true as const, url };
}

/** Approve one of the checked website candidates: download it again (it may have changed), re-check, store. */
export async function approveWebsiteLogo(db: PrismaClient, organizationId: string, url: string, actorId: string, opts: { fetcher?: Fetcher; upload?: typeof putObject } = {}) {
  const src = await db.sourceRecord.findFirst({ where: { organizationId, sourceName: WEBSITE_SOURCE }, orderBy: { retrievedAt: "desc" } });
  const checks = ((src?.payload ?? {}) as { logoChecks?: LogoCheck[] }).logoChecks ?? [];
  const pick = checks.find((c) => c.url === url && c.ok);
  if (!pick) return { ok: false as const, error: "That image isn't one of the checked candidates. Check the website logos again." };
  const r = await politeFetch(url, { fetcher: opts.fetcher, minDelayMs: 0, accept: "image/*", binary: true });
  if (!r.ok || !r.bytes) return { ok: false as const, error: `Couldn't download it again (${r.ok ? "empty file" : r.reason}).` };
  return storeLogo(db, organizationId, r.bytes, { sourceUrl: url, licenseNote: `The firm's own logo, from its website (${pick.from}). Approved by an editor.`, actorId }, opts.upload);
}

export async function removeLogo(db: PrismaClient, organizationId: string, actorId: string) {
  const before = await db.organization.findUniqueOrThrow({ where: { id: organizationId }, select: { logoUrl: true } });
  await db.organization.update({ where: { id: organizationId }, data: { logoUrl: null, imageSourceUrl: null, imageLicenseNote: null } });
  await db.auditLog.create({ data: { actorId, action: "listing.logo.remove", entityType: "Organization", entityId: organizationId, before: { logoUrl: before.logoUrl } } });
}
