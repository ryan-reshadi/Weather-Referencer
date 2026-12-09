import type { Metadata } from "next";
import { AuthPageShell } from "@/components/auth-page-shell";
import { ForgotPasswordForm } from "@/components/forgot-password-form";
import { emailEnabled } from "@/lib/auth";
import { safeCallbackPath } from "@/lib/routing";
import { firstParam } from "@/lib/search-params";

export const metadata: Metadata = {
  title: "Reset your password · Weather Referencer",
  robots: { index: false, follow: false },
};

type SearchParams = { next?: string | string[] };

export default async function ForgotPasswordPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const next = safeCallbackPath(firstParam((await searchParams).next));
  const backHref = `/?next=${encodeURIComponent(next)}`;

  if (!emailEnabled) {
    return (
      <AuthPageShell
        title="Password reset is not available yet"
        description="Email delivery is not configured for this site, so a reset link cannot be sent."
        backHref={backHref}
      >
        <p className="text-sm leading-6 text-ink-soft">
          Sign in with the password you already use. If you are locked out,
          ask the site owner to finish the mail settings.
        </p>
      </AuthPageShell>
    );
  }

  return (
    <AuthPageShell
      title="Reset your password"
      description="Enter the address you sign in with. If it belongs to an account, we will send a link to choose a new password."
      backHref={backHref}
    >
      <ForgotPasswordForm next={next} />
    </AuthPageShell>
  );
}
