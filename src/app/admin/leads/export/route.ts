import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/authz";
import { audit } from "@/lib/audit";

export const dynamic = "force-dynamic";

const cell = (v: unknown) => {
  let s = v instanceof Date ? v.toISOString() : String(v ?? "");
  // Neutralize spreadsheet formulas (CSV injection).
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
};

export async function GET() {
  const user = await requireRole("ADMIN", "/admin/leads");
  const leads = await prisma.lead.findMany({ orderBy: { createdAt: "desc" }, include: { organization: { select: { name: true, slug: true } } } });
  const rows = [
    ["received", "listing", "listing_url", "name", "email", "phone", "message", "consent_to_contact", "forwarded_at"],
    ...leads.map((l) => [l.createdAt, l.organization.name, `/listing/${l.organization.slug}`, l.name, l.email, l.phone, l.message, l.consentToContact, l.forwardedAt]),
  ];
  await audit({ actorId: user.id, action: "leads.export", entityType: "Lead", entityId: "all", after: { count: leads.length } });
  return new Response(rows.map((r) => r.map(cell).join(",")).join("\r\n"), {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="idaholegal-leads-${new Date().toISOString().slice(0, 10)}.csv"`, "cache-control": "no-store" },
  });
}
