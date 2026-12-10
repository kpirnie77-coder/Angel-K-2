import { cleanWebsite, toE164 } from "@/lib/normalize";

/** Fields an owner may ask to change. Name, city and categories go through support instead. */
export const EDITABLE = {
  description: "Description",
  phone: "Phone",
  website: "Website",
  email: "Public email",
  addressLine1: "Street address",
  addressLine2: "Suite or unit",
  postalCode: "ZIP code",
  hoursText: "Office hours",
} as const;
export type EditableField = keyof typeof EDITABLE;

type Current = { description: string | null; phone: string | null; website: string | null; email: string | null; addressLine1: string | null; addressLine2: string | null; postalCode: string | null; hours: unknown };

export const hoursText = (h: unknown) => (h && typeof h === "object" && "text" in h ? String((h as { text: unknown }).text) : "");

/** Validate the owner's form and return only the fields that actually change. */
export function diffEdit(current: Current, input: Record<string, string>) {
  const errors: Record<string, string> = {};
  const next: Partial<Record<EditableField, string | null>> = {};
  const v = (k: EditableField) => (input[k] ?? "").trim();

  if (v("description").length > 1500) errors.description = "Keep the description under 1,500 characters.";
  next.description = v("description") || null;
  if (v("phone")) {
    const p = toE164(v("phone"));
    if (!p) errors.phone = "Enter a 10-digit US phone number.";
    next.phone = p;
  } else next.phone = null;
  if (v("website")) {
    const w = cleanWebsite(v("website"));
    if (!w) errors.website = "Enter a website address like example.com.";
    next.website = w;
  } else next.website = null;
  if (v("email") && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v("email"))) errors.email = "Enter an email address like office@example.com.";
  next.email = v("email").toLowerCase() || null;
  next.addressLine1 = v("addressLine1") || null;
  next.addressLine2 = v("addressLine2") || null;
  if (v("postalCode") && !/^83\d{3}(-\d{4})?$/.test(v("postalCode"))) errors.postalCode = "Enter an Idaho ZIP code (it starts with 83).";
  next.postalCode = v("postalCode") || null;
  if (v("hoursText").length > 300) errors.hoursText = "Keep office hours under 300 characters.";
  next.hoursText = v("hoursText") || null;

  const now: Record<EditableField, string | null> = { ...current, hoursText: hoursText(current.hours) || null } as never;
  const changes = Object.fromEntries(Object.entries(next).filter(([k, val]) => (val ?? null) !== (now[k as EditableField] ?? null))) as Partial<Record<EditableField, string | null>>;
  return { errors, changes };
}
