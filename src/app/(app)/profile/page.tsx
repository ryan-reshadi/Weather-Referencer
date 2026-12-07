import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Settings, Shirt } from "lucide-react";
import { requireSession } from "@/lib/session";
import { displayNameForUser, initialsForUser } from "@/lib/user";

export const metadata: Metadata = {
  title: "Profile",
};

export default async function ProfilePage() {
  const session = await requireSession();
  const name = displayNameForUser(session.user);
  const initials = initialsForUser(session.user);

  return (
    <div className="fade-up">
      <div className="max-w-2xl">
        <p className="eyebrow text-ink-faint">Your account</p>
        <h1 className="mt-2 text-4xl font-semibold tracking-[-0.05em] sm:text-5xl">
          Profile
        </h1>
        <p className="mt-3 max-w-xl text-pretty text-sm leading-6 text-ink-soft">
          The identity behind your wardrobe and forecasts.
        </p>
      </div>

      <section className="surface mt-8 max-w-2xl p-5 sm:p-7">
        <div className="flex items-center gap-4">
          <span
            className="grid size-14 shrink-0 place-items-center rounded-full border border-line bg-paper-deep text-lg font-bold tracking-wide text-ink-soft"
            aria-hidden="true"
          >
            {initials}
          </span>
          <div className="min-w-0">
            <p className="truncate text-xl font-semibold tracking-[-0.03em]">
              {name}
            </p>
            <p className="truncate text-sm text-ink-faint">{session.user.email}</p>
          </div>
        </div>

        <p className="mt-6 border-t border-line pt-4 text-xs leading-5 text-ink-faint">
          Your profile details come from the account you signed in with.
        </p>

        <div className="mt-6 flex flex-wrap gap-2 border-t border-line pt-5">
          <Link
            href="/settings"
            className="pressable inline-flex items-center gap-1.5 rounded-full bg-ink px-4 py-2.5 text-xs font-semibold text-paper hover:bg-sky-deep"
          >
            <Settings aria-hidden="true" className="size-3.5" />
            Settings
            <ArrowRight aria-hidden="true" className="size-3.5" />
          </Link>
          <Link
            href="/wardrobe"
            className="pressable inline-flex items-center gap-1.5 rounded-full border border-line px-4 py-2.5 text-xs font-semibold text-ink-soft hover:border-line-strong hover:bg-paper-deep hover:text-ink"
          >
            <Shirt aria-hidden="true" className="size-3.5" />
            Manage wardrobe
          </Link>
        </div>
      </section>
    </div>
  );
}
