import Link from "next/link";
import { prisma } from "@/lib/db";
import { createListing } from "../../actions";
import { ListingForm } from "../listing-form";

export const metadata = { title: "Add a listing" };

export default async function NewListing() {
  const categories = await prisma.category.findMany({ where: { kind: { in: ["PRACTICE_AREA", "SERVICE_TYPE"] } }, orderBy: [{ kind: "asc" }, { name: "asc" }], select: { id: true, name: true, kind: true } });
  return (
    <div>
      <p><Link href="/admin/listings" className="link">← All listings</Link></p>
      <h1 className="mt-2 text-3xl font-bold">Add a listing</h1>
      <div className="mt-6">
        <ListingForm action={createListing} categories={categories} isNew />
      </div>
    </div>
  );
}
