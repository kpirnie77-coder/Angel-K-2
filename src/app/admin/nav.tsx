"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export type NavItem = { href: string; label: string; phase?: number };

export function AdminNav({ items }: { items: NavItem[] }) {
  const path = usePathname();
  return (
    <nav aria-label="Admin">
      <ul className="space-y-1">
        {items.map((it) => {
          const active = it.href === "/admin" ? path === "/admin" : path.startsWith(it.href);
          return (
            <li key={it.href}>
              <Link
                href={it.href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-11 items-center justify-between rounded-md px-3 font-medium ${active ? "bg-primary text-primary-foreground" : "hover:bg-background hover:underline"}`}
              >
                {it.label}
                {it.phase ? <span className={`text-xs ${active ? "" : "text-muted-foreground"}`}>Phase {it.phase}</span> : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
