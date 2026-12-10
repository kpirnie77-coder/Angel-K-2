"use client";

import { ActionForm, type ActionState } from "@/components/action-form";
import { Field, Textarea } from "@/components/ui/field";

export function ReviewResponseForm({ reviewId, author, action }: { reviewId: string; author: string; action: (s: ActionState, fd: FormData) => Promise<ActionState> }) {
  const id = `resp-${reviewId}`;
  return (
    <ActionForm action={action} submitLabel="Publish response" pendingLabel="Publishing…" hideOnSuccess labels={{ [id]: "Your response" }}>
      {({ errors, values }) => (
        <Field id={id} label={`Your response to ${author}`} required hint="Public and permanent: you get one response per review. Don't confirm that the reviewer is a client or share anything confidential (Idaho Rule of Professional Conduct 1.6)." error={errors[id]}>
          {(d, i) => <Textarea id={id} name={id} required minLength={10} maxLength={1500} rows={4} defaultValue={values[id]} aria-describedby={d} aria-invalid={i} />}
        </Field>
      )}
    </ActionForm>
  );
}
