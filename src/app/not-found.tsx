import Link from "next/link";
import { SearchForm } from "@/components/search-form";

export const metadata = { title: "Page not found", robots: { index: false, follow: true } };

export default function NotFound() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="text-3xl font-bold">Page not found</h1>
      <p className="mt-3 text-lg">The page you asked for doesn&apos;t exist or is no longer listed. Try searching the directory, or go to the <Link href="/" className="link">home page</Link>.</p>
      <div className="mt-8">
        <SearchForm idPrefix="nf" />
      </div>
      <nav aria-label="Popular pages" className="mt-8">
        <h2 className="text-xl font-bold">Popular pages</h2>
        <ul className="mt-2 space-y-1 text-lg">
          <li><Link href="/lawyers" className="link">Lawyers by location</Link></li>
          <li><Link href="/law-firms" className="link">Law firms</Link></li>
          <li><Link href="/legal-services" className="link">Legal services</Link></li>
          <li><Link href="/blog" className="link">Idaho Legal News &amp; Guides</Link></li>
        </ul>
      </nav>
    </div>
  );
}
