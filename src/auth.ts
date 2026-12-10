import NextAuth, { type DefaultSession } from "next-auth";
import Google from "next-auth/providers/google";
import Resend from "next-auth/providers/resend";
import { PrismaAdapter } from "@auth/prisma-adapter";
import type { Role } from "@prisma/client";
import { prisma } from "@/lib/db";
import { sendMagicLink } from "@/lib/email";

declare module "next-auth" {
  interface Session {
    user: { id: string; role: Role } & DefaultSession["user"];
  }
}

const adminEmails = () => (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: PrismaAdapter(prisma),
  session: { strategy: "database" },
  pages: { signIn: "/signin", verifyRequest: "/signin?sent=1" },
  providers: [
    Resend({
      apiKey: process.env.RESEND_API_KEY || "dev",
      from: process.env.EMAIL_FROM ?? "IdahoLegal.org <noreply@idaholegal.org>",
      sendVerificationRequest: ({ identifier, url }) => sendMagicLink(identifier, url),
    }),
    ...(process.env.AUTH_GOOGLE_ID ? [Google] : []),
  ],
  callbacks: {
    session({ session, user }) {
      session.user.id = user.id;
      session.user.role = (user as unknown as { role: Role }).role;
      return session;
    },
  },
  events: {
    async createUser({ user }) {
      if (user.email && adminEmails().includes(user.email.toLowerCase())) {
        await prisma.user.update({ where: { id: user.id! }, data: { role: "ADMIN" } });
      }
    },
  },
});
