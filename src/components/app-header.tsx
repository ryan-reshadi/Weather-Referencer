"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTransition } from "react";
import { LogOut } from "lucide-react";
import { Logo } from "@/components/logo";
import { authClient } from "@/lib/auth-client";

const LINKS = [
  { href: "/forecast", label: "Forecast" },
  { href: "/wardrobe", label: "Wardrobe" },
];

export function AppHeader({
  user,
}: {
  user: { name?: string | null; email: string };
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const name = user.name?.trim() || user.email;
  const initials = name
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  function signOut() {
    startTransition(async () => {
      await authClient.signOut();
      router.push("/");
      router.refresh();
    });
  }

  return (
    <header className="glass-bar sticky top-0 z-30">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-3 px-5 sm:px-8">
        <div className="flex min-w-0 items-center gap-5 sm:gap-8">
          <Logo href="/forecast" />
          <nav aria-label="Main navigation" className="flex items-center gap-1">
            {LINKS.map((link) => {
              const active = pathname.startsWith(link.href);

              return (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={active ? "page" : undefined}
                  className={`pressable rounded-full px-3 py-2 text-sm font-medium transition-colors ${
                    active
                      ? "bg-ink text-paper"
                      : "text-ink-soft hover:bg-paper-deep hover:text-ink"
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2.5">
          <span
            className="grid size-8 shrink-0 place-items-center rounded-full border border-line bg-paper-deep text-[0.65rem] font-bold tracking-wide text-ink-soft"
            aria-hidden="true"
          >
            {initials}
          </span>
          <span className="hidden max-w-36 truncate text-sm font-medium text-ink-soft md:block">
            {name}
          </span>
          <button
            type="button"
            onClick={signOut}
            disabled={pending}
            aria-label="Sign out"
            title="Sign out"
            className="pressable grid size-10 place-items-center rounded-full border border-line text-ink-soft hover:border-line-strong hover:bg-paper-deep hover:text-ink disabled:opacity-50"
          >
            <LogOut aria-hidden="true" className="size-4" />
          </button>
        </div>
      </div>
    </header>
  );
}
