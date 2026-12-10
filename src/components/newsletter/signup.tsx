"use client";

import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { Field, Input } from "@/components/ui/field";
import { subscribeAction } from "@/app/newsletter-actions";

/** Newsletter signup (double opt-in). Render at most once per page: ids are fixed. */
export function NewsletterSignup({ source, headingLevel = 2 }: { source: string; headingLevel?: 2 | 3 }) {
  const H = headingLevel === 2 ? "h2" : "h3";
  return (
    <section id="newsletter" aria-labelledby="newsletter-h" className="mt-12 rounded-lg border-2 border-border p-5">
      <H id="newsletter-h" className="text-xl font-bold">
        Get new articles by email
      </H>
      <p className="mt-2">One email for each new article on Idaho law, usually two a week. We&apos;ll ask you to confirm first, and every email has a one-click unsubscribe link.</p>
      <div className="mt-4">
        <ActionForm action={subscribeAction.bind(null, source)} submitLabel="Subscribe" pendingLabel="Subscribing…" hideOnSuccess labels={{ "nl-email": "Email" }}>
          {({ errors, values }) => (
            <>
              <Field id="nl-email" label="Email" required error={errors["nl-email"]}>
                {(d, i) => <Input id="nl-email" name="nl-email" type="email" autoComplete="email" required maxLength={254} defaultValue={values["nl-email"]} aria-describedby={d} aria-invalid={i} />}
              </Field>
              <div hidden>
                <label htmlFor="nl-website">Leave this empty</label>
                <input id="nl-website" name="website" tabIndex={-1} autoComplete="off" />
              </div>
              <p className="text-sm">
                We use your address only to send the newsletter, never sell or share it, and delete it when you unsubscribe. See our{" "}
                <Link href="/privacy#newsletter" className="link">
                  privacy policy
                </Link>
                .
              </p>
            </>
          )}
        </ActionForm>
      </div>
    </section>
  );
}
