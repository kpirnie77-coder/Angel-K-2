import { Resend } from "resend";
import { renderEmail } from "@/lib/email-layout";

const from = () => process.env.EMAIL_FROM ?? "IdahoLegal.org <noreply@idaholegal.org>";

/** Send a transactional email. Without RESEND_API_KEY (local dev) the message is printed instead. */
export async function sendEmail({ to, subject, text, html }: { to: string; subject: string; text: string; html?: string }) {
  if (!process.env.RESEND_API_KEY) {
    if (process.env.NODE_ENV === "production") throw new Error("RESEND_API_KEY is not set");
    console.info(`\n[email:dev] to=${to}\nsubject: ${subject}\n${text}\n`);
    return;
  }
  // Every message gets the shared accessible layout; callers may pass their own body HTML.
  const fullHtml = html?.startsWith("<!doctype") ? html : renderEmail({ subject, text, bodyHtml: html });
  const { error } = await new Resend(process.env.RESEND_API_KEY).emails.send({ from: from(), to, subject, text, html: fullHtml });
  if (error) throw new Error(`Resend: ${error.message}`);
}

export async function sendMagicLink(to: string, url: string) {
  await sendEmail({
    to,
    subject: "Your IdahoLegal.org sign-in link",
    text: `Use this link to sign in to IdahoLegal.org:\n\n${url}\n\nThe link works once and expires in 24 hours. If you didn't ask for it, you can ignore this email.`,
    html: renderEmail({
      subject: "Your IdahoLegal.org sign-in link",
      bodyHtml: "<p style=\"margin:0 0 16px;\">Use the button below to sign in. The link works once and expires in 24 hours.</p>",
      action: { label: "Sign in to IdahoLegal.org", url },
      reason: "You're getting this email because someone asked to sign in to IdahoLegal.org with this address. If it wasn't you, ignore it: nothing happens unless the link is used.",
    }),
  });
}

/**
 * Best-effort notification: a failed email is logged, never thrown, so it can't
 * undo or break the action it reports on (claim approval, webhook handling…).
 */
export async function notify(m: { to: string; subject: string; text: string; html?: string }) {
  try {
    await sendEmail(m);
  } catch (e) {
    console.error(`[email] notification to ${m.to} failed: ${(e as Error).message}`);
  }
}
