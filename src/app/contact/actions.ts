"use server";

import type { ActionState } from "@/components/action-form";
import { prisma } from "@/lib/db";
import { notify } from "@/lib/email";
import { requestIpHash } from "@/lib/client-ip";
import { CONTACT_TOPICS, ContactInput } from "@/lib/contact";
import { siteUrl } from "@/lib/utils";

const values = (fd: FormData) => Object.fromEntries([...fd.entries()].filter(([k, v]) => typeof v === "string" && !k.startsWith("$")).map(([k, v]) => [k, String(v)]));
const FIELD: Record<string, string> = { name: "c-name", email: "c-email", topic: "c-topic", message: "c-message" };

export async function sendContact(_s: ActionState, fd: FormData): Promise<ActionState> {
  const done: ActionState = { ok: true, message: "Thanks, your message is on its way. We usually reply within two business days." };
  if (String(fd.get("website") ?? "")) return done; // honeypot
  const parsed = ContactInput.safeParse({ name: fd.get("c-name"), email: fd.get("c-email"), topic: fd.get("c-topic"), message: fd.get("c-message") });
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const i of parsed.error.issues) errors[FIELD[String(i.path[0])] ?? String(i.path[0])] ??= i.message;
    return { message: "Fix the highlighted fields.", errors, values: values(fd) };
  }
  const ipHash = await requestIpHash();
  const recent = await prisma.contactMessage.count({ where: { ipHash, createdAt: { gt: new Date(Date.now() - 3600_000) } } });
  if (recent >= 5) return { message: "You've sent several messages in the last hour. Please try again later.", values: values(fd) };
  const d = parsed.data;
  const m = await prisma.contactMessage.create({ data: { name: d.name, email: d.email, topic: d.topic, message: d.message, ipHash } });
  const to = process.env.CONTACT_EMAIL;
  if (to) await notify({ to, subject: `[Contact] ${CONTACT_TOPICS[d.topic]} from ${d.name}`, text: `${d.message}\n\nFrom: ${d.name} <${d.email}>\nInbox: ${siteUrl(`/admin/leads#msg-${m.id}`)}` });
  return done;
}
