"use server";

import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { z } from "zod";
import type { ActionState } from "@/components/action-form";
import { prisma } from "@/lib/db";
import { notify } from "@/lib/email";
import { siteUrl } from "@/lib/utils";

const LeadSchema = z.object({
  name: z.string().trim().min(1, "Enter your name.").max(120),
  email: z.string().trim().toLowerCase().email("Enter an email address like name@example.com."),
  phone: z.string().trim().max(30).optional(),
  message: z.string().trim().min(10, "Write a short message (at least 10 characters).").max(3000, "Keep the message under 3,000 characters."),
});

const values = (fd: FormData) => Object.fromEntries([...fd.entries()].filter(([k, v]) => typeof v === "string" && !k.startsWith("$")).map(([k, v]) => [k, String(v)]));

/**
 * "Send a message" on a claimed listing. The message is stored as a Lead and emailed to the
 * listing's owner. Consent (TCPA) is explicit and required; nothing is used for marketing.
 */
export async function sendLead(organizationId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  // Honeypot: real people never fill the hidden "website" field.
  if (String(fd.get("website") ?? "")) return { ok: true, message: "Message sent." };
  const parsed = LeadSchema.safeParse({ name: fd.get("name"), email: fd.get("email"), phone: fd.get("phone") || undefined, message: fd.get("message") });
  const errors: Record<string, string> = {};
  if (!parsed.success) for (const i of parsed.error.issues) errors[String(i.path[0])] ??= i.message;
  if (fd.get("consent") !== "on") errors.consent = "Check the box to agree before sending.";
  if (Object.keys(errors).length) return { message: "Fix the highlighted fields.", errors, values: values(fd) };
  const data = parsed.data!;

  const org = await prisma.organization.findUnique({ where: { id: organizationId }, include: { claimedBy: { select: { email: true } } } });
  if (!org || org.status !== "PUBLISHED" || !org.isClaimed || !org.claimedBy?.email) return { message: "This provider isn't accepting messages through IdahoLegal.org. Use the phone number or website on the listing.", values: values(fd) };

  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? h.get("x-real-ip") ?? "unknown";
  const ipHash = createHash("sha256").update(`${process.env.AUTH_SECRET ?? ""}:${ip}`).digest("hex");
  const recent = await prisma.lead.count({ where: { ipHash, createdAt: { gt: new Date(Date.now() - 3600_000) } } });
  if (recent >= 5) return { message: "You've sent several messages in the last hour. Please try again later, or call the provider directly.", values: values(fd) };

  const lead = await prisma.lead.create({
    data: { organizationId, name: data.name, email: data.email, phone: data.phone ?? null, message: data.message, consentToContact: true, sourcePage: `/listing/${org.slug}`, ipHash },
  });
  await notify({
    to: org.claimedBy.email,
    subject: `New message for ${org.name} from IdahoLegal.org`,
    text: `${data.name} sent a message through your listing on IdahoLegal.org.\n\nEmail: ${data.email}\nPhone: ${data.phone ?? "not given"}\n\n${data.message}\n\nThey agreed to be contacted about this inquiry. They are not your client until you agree to represent them.\nSee all messages: ${siteUrl("/dashboard")}`,
  });
  await prisma.lead.update({ where: { id: lead.id }, data: { forwardedAt: new Date() } });
  return { ok: true, message: `Message sent to ${org.name}. They'll reply to ${data.email}${data.phone ? " or by phone" : ""}. IdahoLegal.org doesn't give legal advice and isn't part of the conversation.` };
}
