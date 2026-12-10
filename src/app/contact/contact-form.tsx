"use client";

import { ActionForm } from "@/components/action-form";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { CONTACT_TOPICS } from "@/data/contact-topics";
import { sendContact } from "./actions";

export function ContactForm({ topic, message }: { topic?: string; message?: string }) {
  return (
    <ActionForm action={sendContact} submitLabel="Send message" pendingLabel="Sending…" hideOnSuccess labels={{ "c-name": "Your name", "c-email": "Email", "c-topic": "Topic", "c-message": "Message" }}>
      {({ errors, values }) => (
        <>
          <Field id="c-name" label="Your name" required error={errors["c-name"]}>
            {(d, i) => <Input id="c-name" name="c-name" autoComplete="name" required maxLength={100} defaultValue={values["c-name"]} aria-describedby={d} aria-invalid={i} />}
          </Field>
          <Field id="c-email" label="Email" required hint="We reply to this address." error={errors["c-email"]}>
            {(d, i) => <Input id="c-email" name="c-email" type="email" autoComplete="email" required defaultValue={values["c-email"]} aria-describedby={d} aria-invalid={i} />}
          </Field>
          <Field id="c-topic" label="What is this about?" required error={errors["c-topic"]}>
            {(d, i) => (
              <Select id="c-topic" name="c-topic" required defaultValue={values["c-topic"] ?? topic ?? ""} aria-describedby={d} aria-invalid={i}>
                <option value="" disabled>
                  Choose a topic
                </option>
                {Object.entries(CONTACT_TOPICS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field id="c-message" label="Message" required hint="Please don't send details of a legal matter. We can't give legal advice." error={errors["c-message"]}>
            {(d, i) => <Textarea id="c-message" name="c-message" required minLength={10} maxLength={5000} rows={6} defaultValue={values["c-message"] ?? message} aria-describedby={d} aria-invalid={i} />}
          </Field>
          <div hidden>
            <label htmlFor="c-website">Leave this empty</label>
            <input id="c-website" name="website" tabIndex={-1} autoComplete="off" />
          </div>
        </>
      )}
    </ActionForm>
  );
}
