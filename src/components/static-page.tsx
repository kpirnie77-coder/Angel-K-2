import { Breadcrumbs } from "@/components/breadcrumbs";

export function StaticPage({ title, path, updated, children }: { title: string; path: string; updated?: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-6">
      <Breadcrumbs items={[{ name: "Home", href: "/" }, { name: title, href: path }]} />
      <h1 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl">{title}</h1>
      {updated ? <p className="mt-2 text-sm text-muted-foreground">Last updated {updated}</p> : null}
      <div className="prose-link mt-6 space-y-4 text-lg [&_h2]:mt-8 [&_h2]:text-2xl [&_h2]:font-bold [&_li]:ml-6 [&_ol]:list-decimal [&_ul]:list-disc">{children}</div>
    </div>
  );
}
