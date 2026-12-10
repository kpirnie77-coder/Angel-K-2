"use client";

import { useActionState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import type { FormState } from "../actions";

type Category = { id: string; name: string; kind: string };
type Values = Partial<Record<"name" | "slug" | "entityType" | "status" | "statusReason" | "description" | "website" | "phone" | "email" | "addressLine1" | "addressLine2" | "city" | "postalCode", string | null>> & {
  categoryIds?: string[];
  primaryCategoryId?: string | null;
};

const LABELS: Record<string, string> = { name: "Name", slug: "URL slug", city: "City", phone: "Phone", website: "Website", email: "Email", postalCode: "ZIP code", sourceUrl: "Source web address", sourceName: "Source name" };

export function ListingForm({ action, values: initial = {}, categories, isNew = false }: { action: (s: FormState, fd: FormData) => Promise<FormState>; values?: Values; categories: Category[]; isNew?: boolean }) {
  const [state, formAction, pending] = useActionState(action, {});
  const summaryRef = useRef<HTMLDivElement>(null);
  const e = state.errors ?? {};
  const values: Values & { sourceName?: string; sourceUrl?: string } = { ...initial, ...(state.values as Values | undefined) };
  // Move focus to the error summary so screen-reader and keyboard users learn what failed.
  useEffect(() => {
    if (state.message) summaryRef.current?.focus();
  }, [state]);
  const v = (k: keyof Values) => (values[k] as string | null | undefined) ?? "";

  return (
    <form action={formAction} className="space-y-6" noValidate>
      {state.message ? (
        <div ref={summaryRef} tabIndex={-1} role={state.ok ? "status" : "alert"} className={`rounded-lg border-2 p-4 font-semibold ${state.ok ? "border-success" : "border-danger"}`}>
          <p>{state.message}</p>
          {Object.keys(e).length ? (
            <ul className="mt-2 list-disc pl-6 font-normal">
              {Object.entries(e).map(([k, msg]) => (
                <li key={k}>
                  <a href={`#${k}`} className="link">{LABELS[k] ?? k}: {msg}</a>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-2 text-xl font-bold">Basics</legend>
        <Field id="name" label="Name" required error={e.name}>{(d, i) => <Input id="name" name="name" defaultValue={v("name")} required aria-describedby={d} aria-invalid={i} />}</Field>
        <Field id="slug" label="URL slug" hint={isNew ? "Leave blank to build it from the name and city." : "Changing this adds a permanent redirect from the old URL."} error={e.slug}>
          {(d, i) => <Input id="slug" name="slug" defaultValue={v("slug")} aria-describedby={d} aria-invalid={i} />}
        </Field>
        <Field id="entityType" label="Type">
          {(d) => (
            <Select id="entityType" name="entityType" defaultValue={v("entityType") || "FIRM"} aria-describedby={d}>
              <option value="FIRM">Law firm</option>
              <option value="SOLO">Solo attorney</option>
              <option value="SERVICE">Legal service</option>
              <option value="NONPROFIT">Nonprofit</option>
              <option value="GOV">Government office</option>
              <option value="COURT">Court</option>
            </Select>
          )}
        </Field>
        <Field id="status" label="Status" hint="Only published listings appear on the site.">
          {(d) => (
            <Select id="status" name="status" defaultValue={v("status") || "DRAFT"} aria-describedby={d}>
              {["DRAFT", "PUBLISHED", "UNPUBLISHED", "DUPLICATE", "CLOSED"].map((s) => <option key={s} value={s}>{s.toLowerCase()}</option>)}
            </Select>
          )}
        </Field>
        <Field id="statusReason" label="Status note (internal)" className="sm:col-span-2">{(d) => <Input id="statusReason" name="statusReason" defaultValue={v("statusReason")} aria-describedby={d} />}</Field>
        <Field id="description" label="Description" hint="Factual only. No “best”, “expert” or “specialist”, and no promised results (IRPC 7.1, 7.4)." className="sm:col-span-2">
          {(d) => <Textarea id="description" name="description" defaultValue={v("description")} aria-describedby={d} />}
        </Field>
      </fieldset>

      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-2 text-xl font-bold">Contact and location</legend>
        <Field id="phone" label="Phone" error={e.phone}>{(d, i) => <Input id="phone" name="phone" type="tel" autoComplete="off" defaultValue={v("phone")} aria-describedby={d} aria-invalid={i} />}</Field>
        <Field id="email" label="Email" error={e.email}>{(d, i) => <Input id="email" name="email" type="email" autoComplete="off" defaultValue={v("email")} aria-describedby={d} aria-invalid={i} />}</Field>
        <Field id="website" label="Website" error={e.website} className="sm:col-span-2">{(d, i) => <Input id="website" name="website" type="url" defaultValue={v("website")} aria-describedby={d} aria-invalid={i} />}</Field>
        <Field id="addressLine1" label="Street address">{(d) => <Input id="addressLine1" name="addressLine1" defaultValue={v("addressLine1")} aria-describedby={d} />}</Field>
        <Field id="addressLine2" label="Suite or unit">{(d) => <Input id="addressLine2" name="addressLine2" defaultValue={v("addressLine2")} aria-describedby={d} />}</Field>
        <Field id="city" label="City" required hint="Must be an Idaho city in our lookup to publish. The county is filled in for you." error={e.city}>
          {(d, i) => <Input id="city" name="city" defaultValue={v("city")} required aria-describedby={d} aria-invalid={i} />}
        </Field>
        <Field id="postalCode" label="ZIP code" error={e.postalCode}>{(d, i) => <Input id="postalCode" name="postalCode" inputMode="numeric" defaultValue={v("postalCode")} aria-describedby={d} aria-invalid={i} />}</Field>
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-xl font-bold">Categories</legend>
        <p className="mb-3 text-muted-foreground">Check every category that applies, then choose the primary one.</p>
        <div className="grid gap-x-6 gap-y-1 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map((c) => (
            <div key={c.id} className="flex min-h-11 items-center gap-3">
              <input type="checkbox" id={`cat-${c.id}`} name="categoryIds" value={c.id} defaultChecked={values.categoryIds?.includes(c.id)} className="h-6 w-6" />
              <label htmlFor={`cat-${c.id}`}>
                {c.name}
                {c.kind === "SERVICE_TYPE" ? <span className="text-sm text-muted-foreground"> (service)</span> : null}
              </label>
            </div>
          ))}
        </div>
        <Field id="primaryCategoryId" label="Primary category" hint="Must be one of the checked categories. Defaults to the first one checked." className="mt-4 max-w-md">
          {(d) => (
            <Select id="primaryCategoryId" name="primaryCategoryId" defaultValue={values.primaryCategoryId ?? ""} aria-describedby={d}>
              <option value="">First checked category</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          )}
        </Field>
      </fieldset>

      {isNew ? (
        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-2 text-xl font-bold">Source</legend>
          <p className="text-muted-foreground sm:col-span-2">Every listing must trace to a source. Enter where this information came from.</p>
          <Field id="sourceName" label="Source name" required hint="For example: Firm website, Idaho State Bar roster" error={e.sourceName}>
            {(d, i) => <Input id="sourceName" name="sourceName" defaultValue={values.sourceName ?? ""} required aria-describedby={d} aria-invalid={i} />}
          </Field>
          <Field id="sourceUrl" label="Source web address" required error={e.sourceUrl}>{(d, i) => <Input id="sourceUrl" name="sourceUrl" type="url" defaultValue={values.sourceUrl ?? ""} required aria-describedby={d} aria-invalid={i} />}</Field>
        </fieldset>
      ) : null}

      <Button type="submit" disabled={pending} aria-disabled={pending}>
        {pending ? "Saving…" : isNew ? "Create listing" : "Save changes"}
      </Button>
    </form>
  );
}
