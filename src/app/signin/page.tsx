import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthError } from "next-auth";
import { signIn } from "@/auth";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";

export const metadata: Metadata = { title: "Sign in", robots: { index: false, follow: false } };

type Props = { searchParams: Promise<{ callbackUrl?: string; sent?: string; error?: string }> };

function safeCallback(raw?: string) {
  return raw && raw.startsWith("/") && !raw.startsWith("//") ? raw : "/dashboard";
}

export default async function SignInPage({ searchParams }: Props) {
  const { callbackUrl, sent, error } = await searchParams;
  const cb = safeCallback(callbackUrl);

  async function emailSignIn(formData: FormData) {
    "use server";
    const email = String(formData.get("email") ?? "").trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) redirect(`/signin?error=email&callbackUrl=${encodeURIComponent(cb)}`);
    try {
      await signIn("resend", { email, redirectTo: cb });
    } catch (e) {
      if (e instanceof AuthError) redirect(`/signin?error=send&callbackUrl=${encodeURIComponent(cb)}`);
      throw e;
    }
  }

  async function googleSignIn() {
    "use server";
    await signIn("google", { redirectTo: cb });
  }

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      {/* eslint-disable-next-line @next/next/no-img-element -- small static brand file, already sized */}
      <img src="/brand/emblem.webp" alt="" width={240} height={240} className="mb-4 h-20 w-20" />
      <h1 className="text-3xl font-bold">Sign in</h1>
      {sent ? (
        <div role="status" className="mt-6 rounded-lg border-2 border-success p-4">
          <p className="font-semibold">Check your email.</p>
          <p className="mt-1">We sent you a sign-in link. It works once and expires in 24 hours.</p>
        </div>
      ) : (
        <>
          <p className="mt-2">For listing owners, editors and administrators. We&apos;ll email you a one-time sign-in link; there&apos;s no password.</p>
          {error ? (
            <div role="alert" className="mt-4 rounded-lg border-2 border-danger p-4 font-semibold text-danger">
              {error === "email" ? "Enter a valid email address, like name@example.com." : "We couldn't send the link. Please try again."}
            </div>
          ) : null}
          <form action={emailSignIn} className="mt-6 space-y-4" noValidate>
            <Field id="email" label="Email address" required error={error === "email" ? "Enter a valid email address." : undefined}>
              {(describedBy, invalid) => <Input id="email" name="email" type="email" autoComplete="email" required aria-describedby={describedBy} aria-invalid={invalid} />}
            </Field>
            <Button type="submit" className="w-full">
              Email me a sign-in link
            </Button>
          </form>
          {process.env.AUTH_GOOGLE_ID ? (
            <form action={googleSignIn} className="mt-4">
              <Button type="submit" variant="outline" className="w-full">
                Continue with Google
              </Button>
            </form>
          ) : null}
        </>
      )}
    </div>
  );
}
