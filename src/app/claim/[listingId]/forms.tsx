"use client";

import { ActionForm, CheckboxField, type ActionState } from "@/components/action-form";
import { Field, Input, Textarea } from "@/components/ui/field";

export function ClaimForm({ action }: { action: (s: ActionState, fd: FormData) => Promise<ActionState> }) {
  return (
    <ActionForm action={action} submitLabel="Claim this listing" hideOnSuccess labels={{ roleAtFirm: "Your role", barNumber: "Bar number", authorized: "Authorization" }}>
      {({ errors, values }) => (
        <>
          <Field id="roleAtFirm" label="Your role at the firm or business" required error={errors.roleAtFirm}>
            {(d, i) => <Input id="roleAtFirm" name="roleAtFirm" defaultValue={values.roleAtFirm} autoComplete="organization-title" aria-describedby={d} aria-invalid={i} />}
          </Field>
          <Field id="barNumber" label="Idaho State Bar number (optional)" hint="Helps us verify attorneys faster. Digits only." error={errors.barNumber}>
            {(d, i) => <Input id="barNumber" name="barNumber" inputMode="numeric" defaultValue={values.barNumber} aria-describedby={d} aria-invalid={i} />}
          </Field>
          <CheckboxField id="authorized" name="authorized" label="I am this provider, or I am authorized to manage this listing on their behalf." error={errors.authorized} defaultChecked={values.authorized === "on"} />
        </>
      )}
    </ActionForm>
  );
}

export function RemovalForm({ action, defaultName }: { action: (s: ActionState, fd: FormData) => Promise<ActionState>; defaultName?: string }) {
  return (
    <ActionForm action={action} submitLabel="Remove this listing" pendingLabel="Removing…" hideOnSuccess labels={{ requesterName: "Your name", authorized: "Authorization" }}>
      {({ errors, values }) => (
        <>
          <Field id="requesterName" label="Your name" required error={errors.requesterName}>
            {(d, i) => <Input id="requesterName" name="requesterName" autoComplete="name" defaultValue={values.requesterName ?? defaultName} aria-describedby={d} aria-invalid={i} />}
          </Field>
          <Field id="reason" label="Reason (optional)" hint="You don't have to give a reason.">
            {(d) => <Textarea id="reason" name="reason" defaultValue={values.reason} aria-describedby={d} />}
          </Field>
          <CheckboxField id="authorized" name="authorized" label="I am this provider, or I am authorized to act for them." error={errors.authorized} defaultChecked={values.authorized === "on"} />
        </>
      )}
    </ActionForm>
  );
}
