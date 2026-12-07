"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { ArrowUpRight, MapPin, Trash2 } from "lucide-react";
import { deleteSavedLocation } from "@/lib/actions/saved-locations";
import type { SavedLocation } from "@/lib/saved-locations";
import { forecastPath } from "@/lib/weather/location-label";

const REMOVE_FAILED = "That place could not be removed. Try again.";

export function SavedLocationsList({
  locations,
}: {
  locations: SavedLocation[];
}) {
  const [error, setError] = useState("");
  const [removing, setRemoving] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function remove(id: string) {
    setError("");
    setRemoving(id);

    startTransition(async () => {
      try {
        const result = await deleteSavedLocation(id);

        if (!result.ok) {
          setError(result.message ?? REMOVE_FAILED);
        }
      } catch {
        setError(REMOVE_FAILED);
      } finally {
        setRemoving(null);
      }
    });
  }

  return (
    <div>
      <ul className="space-y-2">
        {locations.map((place) => {
          const isRemoving = pending && removing === place.id;

          return (
            <li
              key={place.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line bg-paper px-3.5 py-3"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <MapPin
                  aria-hidden="true"
                  className="size-4 shrink-0 text-ink-faint"
                />
                <p className="truncate text-sm font-semibold">{place.label}</p>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <Link
                  href={forecastPath(place)}
                  className="pressable inline-flex items-center gap-1 rounded-full border border-line px-3 py-1.5 text-xs font-semibold text-ink-soft hover:border-line-strong hover:bg-paper-deep hover:text-ink"
                >
                  Open
                  <ArrowUpRight aria-hidden="true" className="size-3.5" />
                </Link>
                <button
                  type="button"
                  onClick={() => remove(place.id)}
                  disabled={isRemoving}
                  aria-label={`Remove ${place.label}`}
                  title="Remove"
                  className="grid size-9 place-items-center rounded-full text-ink-faint hover:bg-danger/10 hover:text-danger disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <Trash2 aria-hidden="true" className="size-3.5" />
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      {error && (
        <p role="alert" className="mt-3 text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
