"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AccountMenu } from "@/components/account-menu";
import { Logo } from "@/components/logo";
import type { SavedLocation } from "@/lib/saved-locations";

const LINKS = [
  { href: "/forecast", label: "Forecast" },
  { href: "/wardrobe", label: "Wardrobe" },
];

export function AppHeader({
  user,
  savedLocations,
}: {
  user: { name?: string | null; email: string };
  savedLocations: SavedLocation[];
}) {
  const pathname = usePathname();

  return (
    <header className="glass-bar sticky top-0 z-30">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-3 px-5 sm:px-8">
        <div className="flex min-w-0 items-center gap-3 sm:gap-8">
          <Logo href="/forecast" compact />
          <nav aria-label="Main navigation" className="flex items-center gap-1">
            {LINKS.map((link) => {
              const active = pathname.startsWith(link.href);

              return (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={active ? "page" : undefined}
                  className={`pressable rounded-full px-2.5 py-2 text-sm font-medium transition-colors sm:px-3 ${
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

        {/* Remounting on navigation closes the account menu with the route. */}
        <AccountMenu
          key={pathname}
          user={user}
          savedLocations={savedLocations}
        />
      </div>
    </header>
  );
}
