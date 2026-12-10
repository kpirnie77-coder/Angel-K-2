import type { Metadata } from "next";
import { requireRole } from "@/lib/authz";
import { signOut } from "@/auth";
import { AdminNav } from "./nav";
import { ADMIN_NAV } from "./nav-items";

export const metadata: Metadata = { title: { default: "Admin", template: "%s · Admin | IdahoLegal.org" }, robots: { index: false, follow: false } };



export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireRole("EDITOR", "/admin");
  return (
    <div className="mx-auto grid max-w-7xl grid-cols-1 gap-6 px-4 py-6 md:grid-cols-[220px_minmax(0,1fr)]">
      <div className="space-y-4 rounded-lg bg-surface p-3 md:self-start">
        <p className="px-3 text-sm text-muted-foreground">
          Signed in as <span className="font-semibold text-foreground">{user.email}</span> ({user.role.toLowerCase()})
        </p>
        <AdminNav items={ADMIN_NAV} />
        <form
          action={async () => {
            "use server";
            await signOut({ redirectTo: "/" });
          }}
        >
          <button type="submit" className="min-h-11 w-full rounded-md px-3 text-left font-medium text-primary underline-offset-4 hover:underline">
            Sign out
          </button>
        </form>
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
