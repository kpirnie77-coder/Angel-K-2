import Link from "next/link";
import { SearchForm } from "@/components/search-form";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="text-3xl font-bold">Page not found</h1>
      <p className="mt-3 text-lg">The page you asked for doesn&apos;t exist or is no longer listed. Try searching the directory, or go to the <Link href="/" className="link">home page</Link>.</p>
      <div className="mt-8">
        <SearchForm idPrefix="nf" />
      </div>
    </div>
  );
}
