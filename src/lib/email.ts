import { Resend } from "resend";

const from = () => process.env.EMAIL_FROM ?? "IdahoLegal.org <noreply@idaholegal.org>";

/** Send a transactional email. Without RESEND_API_KEY (local dev) the message is printed instead. */
export async function sendEmail({ to, subject, text, html }: { to: string; subject: string; text: string; html?: string }) {
  if (!process.env.RESEND_API_KEY) {
    if (process.env.NODE_ENV === "production") throw new Error("RESEND_API_KEY is not set");
    console.info(`\n[email:dev] to=${to}\nsubject: ${subject}\n${text}\n`);
    return;
  }
  // TODO(POST-LAUNCH): move templates to React Email components.
  const { error } = await new Resend(process.env.RESEND_API_KEY).emails.send({ from: from(), to, subject, text, html });
  if (error) throw new Error(`Resend: ${error.message}`);
}

export async function sendMagicLink(to: string, url: string) {
  await sendEmail({
    to,
    subject: "Your IdahoLegal.org sign-in link",
    text: `Use this link to sign in to IdahoLegal.org:\n\n${url}\n\nThe link works once and expires in 24 hours. If you didn't ask for it, you can ignore this email.`,
    html: `<p>Use this link to sign in to IdahoLegal.org:</p><p><a href="${url}">Sign in to IdahoLegal.org</a></p><p>The link works once and expires in 24 hours. If you didn't ask for it, you can ignore this email.</p>`,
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
