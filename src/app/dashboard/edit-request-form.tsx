"use client";

import { ActionForm, type ActionState } from "@/components/action-form";
import { Field, Input, Textarea } from "@/components/ui/field";

type Values = { description: string; phone: string; website: string; email: string; addressLine1: string; addressLine2: string; postalCode: string; hoursText: string };

export function EditRequestForm({ action, listingId, current }: { action: (s: ActionState, fd: FormData) => Promise<ActionState>; listingId: string; current: Values }) {
  const f = (k: string) => `${k}-${listingId}`;
  return (
    <ActionForm action={action} submitLabel="Send changes for review" pendingLabel="Sending…">
      {({ errors, values }) => {
        const val = (k: keyof Values) => values[k] ?? current[k];
        const text = (k: keyof Values, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}, hint?: string) => (
          <Field id={f(k)} label={label} hint={hint} error={errors[k]}>
            {(d, i) => <Input id={f(k)} name={k} defaultValue={val(k)} key={val(k)} aria-describedby={d} aria-invalid={i} {...props} />}
          </Field>
        );
        return (
          <>
            <Field id={f("description")} label="Description" hint="Plain facts about your practice. No guarantees of results or claims to be a specialist unless certified (Idaho RPC 7.1, 7.4)." error={errors.description}>
              {(d, i) => <Textarea id={f("description")} name="description" maxLength={1500} defaultValue={val("description")} key={val("description")} aria-describedby={d} aria-invalid={i} />}
            </Field>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {text("phone", "Phone", { type: "tel", autoComplete: "tel" })}
              {text("website", "Website", { inputMode: "url", autoComplete: "url" })}
              {text("email", "Public email", { type: "email", autoComplete: "email" })}
              {text("postalCode", "ZIP code", { inputMode: "numeric", autoComplete: "postal-code" })}
              {text("addressLine1", "Street address", { autoComplete: "address-line1" })}
              {text("addressLine2", "Suite or unit", { autoComplete: "address-line2" })}
            </div>
            {text("hoursText", "Office hours", {}, "For example: Mon–Fri 8 a.m.–5 p.m.")}
            <Field id={f("note")} label="Note for our editors (optional)" error={errors.note}>
              {(d, i) => <Textarea id={f("note")} name="note" maxLength={1000} defaultValue={values.note} aria-describedby={d} aria-invalid={i} />}
            </Field>
          </>
        );
      }}
    </ActionForm>
  );
}
