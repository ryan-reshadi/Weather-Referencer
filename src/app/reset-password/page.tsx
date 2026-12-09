import type { Metadata } from "next";
import { AuthPageShell } from "@/components/auth-page-shell";
import { ResetPasswordForm } from "@/components/reset-password-form";
import { emailEnabled } from "@/lib/auth";
import { safeCallbackPath } from "@/lib/routing";
import { firstParam } from "@/lib/search-params";

export const metadata: Metadata = {
  title: "Choose a new password · Weather Referencer",
  robots: { index: false, follow: false },
};

type SearchParams = {
  token?: string | string[];
  error?: string | string[];
  next?: string | string[];
};

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const token = firstParam(params.token);
  const errorCode = firstParam(params.error);
  const next = safeCallbackPath(firstParam(params.next));
  const signInHref = `/?next=${encodeURIComponent(next)}`;
  const newLinkHref = `/forgot-password?next=${encodeURIComponent(next)}`;

  if (!emailEnabled) {
    return (
      <AuthPageShell
        title="Password reset is not available yet"
        description="Email delivery is not configured for this site, so a reset link cannot be sent."
        backHref={signInHref}
      >
        <p className="text-sm leading-6 text-ink-soft">
          Sign in with the password you already use.
        </p>
      </AuthPageShell>
    );
  }

  if (!token || errorCode) {
    return (
      <AuthPageShell
        title="That link did not work"
        description="The reset link is invalid or has expired. Request a new one and use it within an hour."
        backHref={newLinkHref}
        backLabel="Request a new link"
      >
        <p className="text-sm leading-6 text-ink-soft">
          If you did not ask for a reset, ignore the email. Your password stays
          the same.
        </p>
      </AuthPageShell>
    );
  }

  return (
    <AuthPageShell
      title="Choose a new password"
      description="Use at least 8 characters. This link works once."
      backHref={signInHref}
    >
      <ResetPasswordForm token={token} next={next} />
    </AuthPageShell>
  );
}
