"use client";

import { usePathname } from "next/navigation";
import { AccountMenu } from "@/components/account-menu";
import { Logo } from "@/components/logo";
import type { SavedLocation } from "@/lib/saved-locations";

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
        <Logo href="/forecast" label="Weather Referencer forecast" />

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
