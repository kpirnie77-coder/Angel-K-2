import { prisma } from "@/lib/db";

export const metadata = { title: "Audit log" };
export const dynamic = "force-dynamic";

export default async function Audit() {
  const rows = await prisma.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 200 });
  const actors = await prisma.user.findMany({ where: { id: { in: rows.map((r) => r.actorId).filter(Boolean) as string[] } }, select: { id: true, email: true } });
  return (
    <div>
      <h1 className="text-3xl font-bold">Audit log</h1>
      <div className="relative overflow-x-auto" tabIndex={0} role="region" aria-label="Audit log table">
        <table className="mt-4 w-full min-w-[640px] text-left text-sm">
          <caption className="py-2 text-left text-muted-foreground">Latest 200 changes</caption>
          <thead><tr className="border-b-2 border-border"><th scope="col" className="py-2 pr-4">When</th><th scope="col" className="py-2 pr-4">Who</th><th scope="col" className="py-2 pr-4">Action</th><th scope="col" className="py-2">Record</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-border">
                <td className="py-2 pr-4">{r.createdAt.toLocaleString("en-US")}</td>
                <td className="py-2 pr-4">{actors.find((a) => a.id === r.actorId)?.email ?? "system"}</td>
                <td className="py-2 pr-4">{r.action}</td>
                <td className="py-2 break-all">{r.entityType} {r.entityId.slice(0, 60)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
