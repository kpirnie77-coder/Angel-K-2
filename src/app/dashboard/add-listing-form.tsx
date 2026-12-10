"use client";

import { ActionForm, type ActionState } from "@/components/action-form";
import { Field, Input, Select } from "@/components/ui/field";

export function AddListingForm({ action, categories }: { action: (s: ActionState, fd: FormData) => Promise<ActionState>; categories: { id: string; name: string; kind: string }[] }) {
  return (
    <ActionForm action={action} submitLabel="Submit for review" hideOnSuccess labels={{ name: "Name", city: "City", website: "Website", phone: "Phone", categoryId: "Main category" }}>
      {({ errors, values }) => (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="name" label="Firm or business name" required error={errors.name}>
            {(d, i) => <Input id="name" name="name" autoComplete="organization" defaultValue={values.name} aria-describedby={d} aria-invalid={i} />}
          </Field>
          <Field id="entityType" label="Type">
            {(d) => (
              <Select id="entityType" name="entityType" defaultValue={values.entityType ?? "FIRM"} aria-describedby={d}>
                <option value="FIRM">Law firm</option>
                <option value="SOLO">Solo attorney</option>
                <option value="SERVICE">Legal service (not a law firm)</option>
              </Select>
            )}
          </Field>
          <Field id="website" label="Website" required hint="We use your site as the source for this listing." error={errors.website}>
            {(d, i) => <Input id="website" name="website" type="url" autoComplete="url" defaultValue={values.website} aria-describedby={d} aria-invalid={i} />}
          </Field>
          <Field id="phone" label="Office phone" error={errors.phone}>
            {(d, i) => <Input id="phone" name="phone" type="tel" autoComplete="tel" defaultValue={values.phone} aria-describedby={d} aria-invalid={i} />}
          </Field>
          <Field id="addressLine1" label="Street address">
            {(d) => <Input id="addressLine1" name="addressLine1" autoComplete="street-address" defaultValue={values.addressLine1} aria-describedby={d} />}
          </Field>
          <Field id="city" label="City" required error={errors.city}>
            {(d, i) => <Input id="city" name="city" autoComplete="address-level2" defaultValue={values.city} aria-describedby={d} aria-invalid={i} />}
          </Field>
          <Field id="postalCode" label="ZIP code">
            {(d) => <Input id="postalCode" name="postalCode" inputMode="numeric" autoComplete="postal-code" defaultValue={values.postalCode} aria-describedby={d} />}
          </Field>
          <Field id="categoryId" label="Main practice area or service" required error={errors.categoryId}>
            {(d, i) => (
              <Select id="categoryId" name="categoryId" defaultValue={values.categoryId ?? ""} aria-describedby={d} aria-invalid={i}>
                <option value="">Choose one</option>
                <optgroup label="Practice areas">{categories.filter((c) => c.kind === "PRACTICE_AREA").map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>
                <optgroup label="Legal services">{categories.filter((c) => c.kind === "SERVICE_TYPE").map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>
              </Select>
            )}
          </Field>
        </div>
      )}
    </ActionForm>
  );
}
