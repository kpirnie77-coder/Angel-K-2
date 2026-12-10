"use client";

import { ActionForm, CheckboxField, type ActionState } from "@/components/action-form";
import { Field, Input, Textarea } from "@/components/ui/field";

export function ReviewForm({ action, providerName }: { action: (s: ActionState, fd: FormData) => Promise<ActionState>; providerName: string }) {
  return (
    <ActionForm action={action} submitLabel="Send review" pendingLabel="Sending…" hideOnSuccess labels={{ "rv-name": "Name to show", "rv-email": "Email", "rating-1": "Rating", "rv-body": "Your review", "rv-attest": "Confirmation" }}>
      {({ errors, values }) => (
        <>
          <Field id="rv-name" label="Name to show" required hint="Shown with your review. A first name or initials is fine." error={errors["rv-name"]}>
            {(d, i) => <Input id="rv-name" name="rv-name" autoComplete="given-name" required maxLength={60} defaultValue={values["rv-name"]} aria-describedby={d} aria-invalid={i} />}
          </Field>
          <Field id="rv-email" label="Email" required hint="Only used to confirm your review. Never shown or shared." error={errors["rv-email"]}>
            {(d, i) => <Input id="rv-email" name="rv-email" type="email" autoComplete="email" required defaultValue={values["rv-email"]} aria-describedby={d} aria-invalid={i} />}
          </Field>
          <fieldset aria-describedby={errors["rating-1"] ? "rating-error" : undefined}>
            <legend className="font-semibold">
              Rating<span aria-hidden="true"> *</span>
              <span className="sr-only"> (required)</span>
            </legend>
            <div className="mt-2 flex flex-wrap gap-4">
              {[5, 4, 3, 2, 1].map((n) => (
                <div key={n} className="flex items-center gap-2">
                  <input type="radio" id={`rating-${n}`} name="rating" value={n} defaultChecked={values.rating === String(n)} className="h-6 w-6" />
                  <label htmlFor={`rating-${n}`}>
                    {n} {n === 1 ? "star" : "stars"}
                  </label>
                </div>
              ))}
            </div>
            {errors["rating-1"] ? (
              <p id="rating-error" className="mt-1 text-sm font-semibold text-danger">
                <span aria-hidden="true">⚠ </span>
                {errors["rating-1"]}
              </p>
            ) : null}
          </fieldset>
          <Field id="rv-body" label="Your review" required hint={`What was your experience with ${providerName}? Don't include case details or anything confidential.`} error={errors["rv-body"]}>
            {(d, i) => <Textarea id="rv-body" name="rv-body" required minLength={50} maxLength={3000} rows={6} defaultValue={values["rv-body"]} aria-describedby={d} aria-invalid={i} />}
          </Field>
          <div hidden>
            <label htmlFor="rv-website">Leave this empty</label>
            <input id="rv-website" name="website" tabIndex={-1} autoComplete="off" />
          </div>
          <CheckboxField id="rv-attest" name="rv-attest" label="This review is about my own experience with this provider. I'm not the provider, their employee or a competitor, and I wasn't paid to write it." error={errors["rv-attest"]} defaultChecked={values["rv-attest"] === "on"} />
        </>
      )}
    </ActionForm>
  );
}
