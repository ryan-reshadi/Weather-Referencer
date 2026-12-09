import type { ReactNode } from "react";
import Link from "next/link";
import { Logo } from "@/components/logo";
import { AUTH_LINK_CLASS } from "@/components/auth-styles";

/**
 * The public pages that sit outside the signed-in layout share this frame, so
 * they cannot drift from the sign-in screen they are reached from.
 */
export function AuthPageShell({
  title,
  description,
  children,
  backHref = "/",
  backLabel = "Back to sign in",
}: {
  title: string;
  description: string;
  children: ReactNode;
  backHref?: string;
  backLabel?: string;
}) {
  return (
    <div className="weather-atmosphere min-h-dvh">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-5 sm:px-8">
        <Logo />
      </header>

      <main className="mx-auto w-full max-w-md px-5 pb-16 pt-6 sm:px-8">
        <div className="surface p-5 sm:p-7">
          <h1 className="text-2xl font-semibold tracking-[-0.035em]">{title}</h1>
          <p className="mt-2 text-sm leading-6 text-ink-soft">{description}</p>

          <div className="mt-6">{children}</div>
        </div>

        <p className="mt-6 text-center text-xs text-ink-faint">
          <Link href={backHref} className={AUTH_LINK_CLASS}>
            {backLabel}
          </Link>
        </p>
      </main>
    </div>
  );
}
