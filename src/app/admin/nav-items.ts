import type { NavItem } from "./nav";

export const ADMIN_NAV: NavItem[] = [
  { href: "/admin", label: "Dashboard" },
  { href: "/admin/listings", label: "Listings" },
  { href: "/admin/imports", label: "Imports" },
  { href: "/admin/duplicates", label: "Duplicates" },
  { href: "/admin/bar-checks", label: "Bar checks" },
  { href: "/admin/claims", label: "Claims & requests" },
  { href: "/admin/subscriptions", label: "Subscriptions" },
  { href: "/admin/reviews", label: "Reviews", phase: 5 },
  { href: "/admin/leads", label: "Leads" },
  { href: "/admin/blog", label: "Blog", phase: 4 },
  { href: "/admin/redirects", label: "Redirects", phase: 5 },
  { href: "/admin/audit", label: "Audit log" },
  { href: "/admin/settings", label: "Settings", phase: 5 },
];
