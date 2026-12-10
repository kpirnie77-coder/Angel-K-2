"use client";

import { ActionForm } from "@/components/action-form";
import { Field, Input, Textarea } from "@/components/ui/field";
import { submitPrivacyRequest, verifyPrivacyAction } from "./actions";

export function PrivacyRequestForm() {
  return (
    <ActionForm action={submitPrivacyRequest} submitLabel="Send request" hideOnSuccess labels={{ "pr-kind-DELETE": "Request", "pr-email": "Email", "pr-details": "Details" }}>
      {({ errors, values }) => (
        <>
          <fieldset aria-describedby={errors["pr-kind-DELETE"] ? "pr-kind-error" : undefined}>
            <legend className="font-semibold">
              What would you like us to do? <span className="font-normal">(required)</span>
            </legend>
            {(
              [
                ["DELETE", "Delete the information you hold about me"],
                ["ACCESS", "Send me a copy of the information you hold about me"],
              ] as const
            ).map(([k, label]) => (
              <div key={k} className="mt-2 flex items-center gap-3">
                <input type="radio" id={`pr-kind-${k}`} name="pr-kind" value={k} defaultChecked={values["pr-kind"] === k} className="h-6 w-6 shrink-0" />
                <label htmlFor={`pr-kind-${k}`}>{label}</label>
              </div>
            ))}
            {errors["pr-kind-DELETE"] ? (
              <p id="pr-kind-error" className="mt-1 text-sm font-semibold text-danger">
                <span aria-hidden="true">⚠ </span>
                {errors["pr-kind-DELETE"]}
              </p>
            ) : null}
          </fieldset>
          <Field id="pr-email" label="Your email address" required hint="The address you used on this site. We'll email it a link to confirm the request is yours." error={errors["pr-email"]}>
            {(d, i) => <Input id="pr-email" name="pr-email" type="email" autoComplete="email" required maxLength={254} defaultValue={values["pr-email"]} aria-describedby={d} aria-invalid={i} />}
          </Field>
          <Field id="pr-details" label="Anything else we should know (optional)" hint="For example, another address you used, or a specific message or review." error={errors["pr-details"]}>
            {(d, i) => <Textarea id="pr-details" name="pr-details" rows={3} maxLength={2000} defaultValue={values["pr-details"]} aria-describedby={d} aria-invalid={i} />}
          </Field>
          <div hidden>
            <label htmlFor="pr-website">Leave this empty</label>
            <input id="pr-website" name="website" tabIndex={-1} autoComplete="off" />
          </div>
        </>
      )}
    </ActionForm>
  );
}

/** Landing for the confirmation link (/privacy?request=verify&token=…). Confirms only on the button press. */
export function PrivacyVerifyPanel({ request, token }: { request?: string; token?: string }) {
  if (request !== "verify" || !token) return null;
  return (
    <section aria-labelledby="pr-verify-h" className="rounded-lg border-2 border-primary p-5">
      <h2 id="pr-verify-h" className="!mt-0 text-xl font-bold">
        Confirm your privacy request
      </h2>
      <div className="mt-3">
        <ActionForm action={verifyPrivacyAction.bind(null, token)} submitLabel="Confirm my request" pendingLabel="Confirming…" hideOnSuccess>
          {() => <p>Press the button to confirm the request comes from you. We&apos;ll then complete it within 30 days of when you sent it.</p>}
        </ActionForm>
      </div>
    </section>
  );
}
