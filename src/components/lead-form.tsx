"use client";

import { ActionForm, CheckboxField, type ActionState } from "@/components/action-form";
import { Field, Input, Textarea } from "@/components/ui/field";
import { LEAD_FORM_CONSENT } from "@/data/disclaimers";
import { track } from "@/lib/analytics";

export function LeadForm({ action, providerName }: { action: (s: ActionState, fd: FormData) => Promise<ActionState>; providerName: string }) {
  return (
    <ActionForm action={action} submitLabel={`Send to ${providerName}`} pendingLabel="Sending…" hideOnSuccess onSuccess={() => track("lead_submit", { page_path: location.pathname })} labels={{ name: "Your name", email: "Email", phone: "Phone", message: "Message", consent: "Consent" }}>
      {({ errors, values }) => (
        <>
          <Field id="name" label="Your name" required error={errors.name}>
            {(d, i) => <Input id="name" name="name" autoComplete="name" required defaultValue={values.name} aria-describedby={d} aria-invalid={i} />}
          </Field>
          <Field id="email" label="Email" required error={errors.email}>
            {(d, i) => <Input id="email" name="email" type="email" autoComplete="email" required defaultValue={values.email} aria-describedby={d} aria-invalid={i} />}
          </Field>
          <Field id="phone" label="Phone (optional)" error={errors.phone}>
            {(d, i) => <Input id="phone" name="phone" type="tel" autoComplete="tel" defaultValue={values.phone} aria-describedby={d} aria-invalid={i} />}
          </Field>
          <Field id="message" label="Message" required hint="Describe your situation briefly. Don't include confidential details." error={errors.message}>
            {(d, i) => <Textarea id="message" name="message" required maxLength={3000} defaultValue={values.message} aria-describedby={d} aria-invalid={i} />}
          </Field>
          {/* Honeypot, hidden from everyone including screen readers. */}
          <div hidden>
            <label htmlFor="lead-website">Leave this empty</label>
            <input id="lead-website" name="website" tabIndex={-1} autoComplete="off" />
          </div>
          <CheckboxField id="consent" name="consent" label={LEAD_FORM_CONSENT} error={errors.consent} defaultChecked={values.consent === "on"} />
        </>
      )}
    </ActionForm>
  );
}
