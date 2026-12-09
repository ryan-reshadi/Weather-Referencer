import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthPageShell } from "@/components/auth-page-shell";
import { ResendVerificationForm } from "@/components/resend-verification-form";
import { emailEnabled } from "@/lib/auth";
import { safeCallbackPath } from "@/lib/routing";
import { firstParam } from "@/lib/search-params";
import { getSession } from "@/lib/session";

export const metadata: Metadata = {
  title: "Verify your email · Weather Referencer",
  robots: { index: false, follow: false },
};

const ERROR_TEXT: Record<string, string> = {
  INVALID_TOKEN: "That link is not valid. It may have been used already.",
  TOKEN_EXPIRED: "That link has expired.",
  USER_NOT_FOUND: "That link does not match an account.",
  INVALID_USER: "That link belongs to a different account.",
};

type SearchParams = {
  error?: string | string[];
  next?: string | string[];
  email?: string | string[];
};

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const next = safeCallbackPath(firstParam(params.next));
  const session = await getSession();

  // The handler sets a session before redirecting here, so a verified visitor
  // goes straight on. An expired or reused link arrives with an error instead.
  if (session?.user.emailVerified) redirect(next);

  const errorCode = firstParam(params.error);
  const email = firstParam(params.email) ?? session?.user.email ?? undefined;
  const signInHref = `/?next=${encodeURIComponent(next)}`;

  if (!emailEnabled) {
    return (
      <AuthPageShell
        title="Email verification is not available yet"
        description="Email delivery is not configured for this site, so a verification link cannot be sent."
        backHref={signInHref}
      >
        <p className="text-sm leading-6 text-ink-soft">
          Sign in with the password you already use.
        </p>
      </AuthPageShell>
    );
  }

  return (
    <AuthPageShell
      title={errorCode ? "That link did not work" : "Check your inbox"}
      description={
        errorCode
          ? "Send a new verification link below. The new link works for one hour."
          : "Open the link we emailed you to verify this address. If it did not arrive, send another."
      }
      backHref={signInHref}
    >
      {errorCode && (
        <p
          role="alert"
          className="mb-5 rounded-xl border border-danger/30 bg-danger/5 px-3.5 py-3 text-xs leading-5 text-danger"
        >
          {ERROR_TEXT[errorCode] ?? "That verification link did not work."}
        </p>
      )}

      <ResendVerificationForm defaultEmail={email} next={next} />
    </AuthPageShell>
  );
}
