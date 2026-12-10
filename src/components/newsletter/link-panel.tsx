"use client";

import { ActionForm } from "@/components/action-form";
import { confirmAction, unsubscribeAction } from "@/app/newsletter-actions";

/**
 * Landing for the links in newsletter emails (/blog?newsletter=confirm|unsubscribe&token=…).
 * Rendered on the server from the page's searchParams, so it works without JavaScript.
 * The change happens only when the button is pressed, never on page load, because email
 * security scanners open every link in a message.
 */
export function NewsletterLinkPanel({ kind, token }: { kind?: string; token?: string }) {
  if ((kind !== "confirm" && kind !== "unsubscribe") || !token) return null;
  const confirm = kind === "confirm";
  return (
    <section aria-labelledby="nl-panel-h" className="mt-6 rounded-lg border-2 border-primary p-5">
      <h2 id="nl-panel-h" className="text-xl font-bold">
        {confirm ? "Confirm your newsletter subscription" : "Unsubscribe from the newsletter"}
      </h2>
      <div className="mt-3">
        <ActionForm
          action={(confirm ? confirmAction : unsubscribeAction).bind(null, token)}
          submitLabel={confirm ? "Confirm my subscription" : "Unsubscribe"}
          pendingLabel={confirm ? "Confirming…" : "Unsubscribing…"}
          hideOnSuccess
        >
          {() => <p>{confirm ? "Press the button to start getting one email for each new article." : "Press the button to stop all newsletter emails and delete your address from the list."}</p>}
        </ActionForm>
      </div>
    </section>
  );
}
