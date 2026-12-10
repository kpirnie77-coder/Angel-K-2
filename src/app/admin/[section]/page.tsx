import { notFound } from "next/navigation";
import { ADMIN_NAV } from "../nav-items";

export default async function ComingSoon({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  const item = ADMIN_NAV.find((n) => n.href === `/admin/${section}` && n.phase);
  if (!item) notFound();
  return (
    <div>
      <h1 className="text-3xl font-bold">{item.label}</h1>
      <p className="mt-4 text-lg">This section is scheduled for build phase {item.phase}. The data model for it is already in place.</p>
    </div>
  );
}
