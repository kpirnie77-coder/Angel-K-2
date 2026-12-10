"use server";

import { z } from "zod";
import type { ActionState } from "@/components/action-form";
import { prisma } from "@/lib/db";
import { notify } from "@/lib/email";
import { requestIpHash } from "@/lib/client-ip";
import { confirmSubscription, confirmationEmail, newsletterEnabled, subscribe, unsubscribe } from "@/lib/newsletter";

const Email = z.string().trim().toLowerCase().email("Enter an email address like name@example.com.").max(254);
const THANKS = "Almost done: we've emailed you a link. Open it and press Confirm to start getting the newsletter. If it doesn't arrive in a few minutes, check your spam folder.";

export async function subscribeAction(source: string, _s: ActionState, fd: FormData): Promise<ActionState> {
  if (!newsletterEnabled()) return { message: "The newsletter isn't open yet." };
  if (String(fd.get("website") ?? "")) return { ok: true, message: THANKS };
  const raw = String(fd.get("nl-email") ?? "");
  const parsed = Email.safeParse(raw);
  if (!parsed.success) return { message: "Fix the highlighted field.", errors: { "nl-email": parsed.error.issues[0].message }, values: { "nl-email": raw } };
  const r = await subscribe(prisma, parsed.data, { ipHash: await requestIpHash(), source });
  if (r.status === "rate") return { message: "Too many sign-ups from this connection. Please try again in an hour.", values: { "nl-email": raw } };
  if (r.status === "send") await notify({ to: parsed.data, ...confirmationEmail(r.token) });
  return { ok: true, message: THANKS };
}

export async function confirmAction(token: string): Promise<ActionState> {
  const r = await confirmSubscription(prisma, token);
  if (r === "confirmed") return { ok: true, message: "You're subscribed. You'll get one email for each new article. Every email has a one-click unsubscribe link." };
  if (r === "expired") return { message: "That confirmation link has expired. Please sign up again below." };
  return { message: "That confirmation link isn't valid. It may have been used already. If you're not subscribed, sign up again below." };
}

export async function unsubscribeAction(token: string): Promise<ActionState> {
  const ok = await unsubscribe(prisma, token);
  return ok
    ? { ok: true, message: "You're unsubscribed and your address has been deleted from the newsletter list. You won't get any more newsletter emails." }
    : { message: "That unsubscribe link isn't valid. Use the contact page and we'll remove you." };
}
