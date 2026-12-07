import type { ReactNode } from "react";
import { AppHeader } from "@/components/app-header";
import { getSavedLocations } from "@/lib/data/saved-locations";
import { requireSession } from "@/lib/session";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const session = await requireSession();
  const savedLocations = await getSavedLocations(session.user.id);

  return (
    <div className="weather-atmosphere min-h-dvh">
      <AppHeader user={session.user} savedLocations={savedLocations} />
      <main className="mx-auto w-full max-w-6xl px-5 pb-16 pt-7 sm:px-8 sm:pt-10">
        {children}
      </main>
      <footer className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-6 text-xs text-ink-faint sm:px-8">
        <p>Weather Referencer · made for the clothes you already own.</p>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <a
            href="https://open-meteo.com/"
            target="_blank"
            rel="noreferrer"
            className="underline decoration-line-strong underline-offset-4 hover:text-ink"
          >
            Weather data by Open-Meteo
          </a>
          <span aria-hidden="true">·</span>
          <a
            href="https://www.openstreetmap.org/copyright"
            target="_blank"
            rel="noreferrer"
            className="underline decoration-line-strong underline-offset-4 hover:text-ink"
          >
            Search results © OpenStreetMap contributors
          </a>
        </div>
      </footer>
    </div>
  );
}
