import type { NavItem } from "./nav";

export const ADMIN_NAV: NavItem[] = [
  { href: "/admin", label: "Dashboard" },
  { href: "/admin/listings", label: "Listings" },
  { href: "/admin/imports", label: "Imports" },
  { href: "/admin/duplicates", label: "Duplicates" },
  { href: "/admin/bar-checks", label: "Bar checks" },
  { href: "/admin/claims", label: "Claims & requests" },
  { href: "/admin/subscriptions", label: "Subscriptions" },
  { href: "/admin/reviews", label: "Reviews" },
  { href: "/admin/leads", label: "Leads & messages" },
  { href: "/admin/privacy", label: "Privacy requests" },
  { href: "/admin/blog", label: "Blog" },
  { href: "/admin/redirects", label: "Redirects" },
  { href: "/admin/audit", label: "Audit log" },
  { href: "/admin/settings", label: "Settings" },
];
