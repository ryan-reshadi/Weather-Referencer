"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, MapPin, Search, X } from "lucide-react";
import { signInPath } from "@/lib/routing";
import {
  forecastPath,
  locationLabel,
  locationSearchPath,
} from "@/lib/weather/location-label";
import {
  LOCATION_QUERY_MAX,
  readLocationSearchResponse,
} from "@/lib/weather/location-search";
import type { Location } from "@/lib/weather/types";

const SEARCH_FAILED = "Location search is unavailable right now.";

export function LocationSearch({
  initialLabel,
  compact = false,
}: {
  initialLabel?: string;
  compact?: boolean;
}) {
  const router = useRouter();
  const [query, setQuery] = useState(initialLabel ?? "");
  const [results, setResults] = useState<Location[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [active, setActive] = useState(-1);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const shouldSearch = useRef(false);
  const inputId = useId();
  const listId = useId();

  useEffect(() => {
    const trimmed = query.trim();

    if (!shouldSearch.current) return;

    if (trimmed.length < 2) return;

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError("");

      try {
        const response = await fetch(locationSearchPath(trimmed), {
          signal: controller.signal,
        });
        // An abort during the body read is swallowed by the JSON fallback, so
        // check after reading: a cancelled search must not touch the state.
        const payload = await response.json().catch(() => null);

        if (controller.signal.aborted) return;

        const outcome = readLocationSearchResponse(response.status, payload);

        if (outcome.status === "expired") {
          // A full reload drops the stale client state along with the session.
          window.location.assign(
            signInPath(`${window.location.pathname}${window.location.search}`),
          );
          return;
        }

        if (outcome.status === "limited") {
          // The endpoint names the cap that stopped the search, so the visitor
          // knows waiting is what helps instead of reading it as an outage.
          setError(outcome.message);
          setOpen(true);
          return;
        }

        if (outcome.status === "error") {
          setError(SEARCH_FAILED);
          setOpen(true);
          return;
        }

        setResults(outcome.results);
        setOpen(true);
        setActive(-1);
      } catch (caught) {
        if (caught instanceof DOMException && caught.name === "AbortError") {
          return;
        }
        setError(SEARCH_FAILED);
        setOpen(true);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 250);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  useEffect(() => {
    if (!shouldSearch.current) setQuery(initialLabel ?? "");
  }, [initialLabel]);

  useEffect(() => {
    function onPointerDown(event: PointerEvent) {
      if (
        rootRef.current &&
        event.target instanceof Node &&
        !rootRef.current.contains(event.target)
      ) {
        setOpen(false);
        setActive(-1);
      }
    }

    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, []);

  function select(location: Location) {
    shouldSearch.current = false;
    const label = locationLabel(location);
    setQuery(label);
    setOpen(false);
    setActive(-1);
    setLoading(false);

    router.push(
      forecastPath({
        latitude: location.latitude,
        longitude: location.longitude,
        label,
      }),
    );
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const location = results[active] ?? results[0];
    if (location) select(location);
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!open && results.length) setOpen(true);
      setActive((current) => Math.min(current + 1, results.length - 1));
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((current) => Math.max(current - 1, 0));
      return;
    }

    if (event.key === "Enter") {
      if (open && results[active]) {
        event.preventDefault();
        select(results[active]);
      }
      return;
    }

    if (event.key === "Escape") {
      setOpen(false);
      setActive(-1);
    }
  }

  return (
    <div ref={rootRef} className="relative w-full">
      <form role="search" onSubmit={handleSubmit}>
        <label
          htmlFor={inputId}
          className={compact ? "sr-only" : "mb-2 block text-sm font-medium"}
        >
          Find a place
        </label>
        <div className="relative">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-faint"
          />
          <input
            ref={inputRef}
            id={inputId}
            type="text"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={open}
            aria-controls={listId}
            aria-activedescendant={
              active >= 0 ? `${listId}-option-${active}` : undefined
            }
            autoComplete="off"
            spellCheck={false}
            maxLength={LOCATION_QUERY_MAX}
            placeholder="City, town, or address"
            value={query}
            onChange={(event) => {
              const value = event.target.value;
              shouldSearch.current = true;
              setQuery(value);
              setResults([]);
              setOpen(false);
              setActive(-1);
              setError("");

              if (value.trim().length < 2) setLoading(false);
            }}
            onFocus={() => {
              if (results.length && query.trim().length >= 2) setOpen(true);
            }}
            onKeyDown={handleKeyDown}
            className="h-12 w-full rounded-full border border-line bg-paper-raised pl-10 pr-20 text-sm font-medium text-ink shadow-sm placeholder:text-ink-faint focus:border-line-strong focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2"
          />
          <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-1.5">
            {loading && (
              <Loader2
                aria-hidden="true"
                className="size-4 animate-spin text-ink-faint"
              />
            )}
            {query && (
              <button
                type="button"
                onClick={() => {
                  shouldSearch.current = false;
                  setQuery("");
                  setResults([]);
                  setOpen(false);
                  setActive(-1);
                  setLoading(false);
                  setError("");
                  inputRef.current?.focus();
                }}
                aria-label="Clear location"
                className="grid size-9 place-items-center rounded-full text-ink-faint hover:bg-paper-deep hover:text-ink"
              >
                <X aria-hidden="true" className="size-4" />
              </button>
            )}
          </div>
        </div>
      </form>

      <p className="sr-only" aria-live="polite">
        {loading
          ? "Searching for places."
          : open
            ? `${results.length} ${results.length === 1 ? "place" : "places"} found.`
            : ""}
      </p>

      {open && (
        <div className="absolute left-0 right-0 top-[calc(100%+0.5rem)] z-40 overflow-hidden rounded-2xl border border-line bg-paper-raised p-1.5 shadow-lift">
          {error ? (
            <p role="alert" className="px-3 py-3 text-sm text-danger">
              {error}
            </p>
          ) : results.length === 0 && !loading ? (
            <p className="px-3 py-3 text-sm text-ink-soft">
              No places matched that search.
            </p>
          ) : (
            <ul id={listId} role="listbox" className="max-h-72 overflow-auto">
              {results.map((location, index) => (
                <li
                  key={location.id}
                  id={`${listId}-option-${index}`}
                  role="option"
                  aria-selected={index === active}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => select(location)}
                  className={`flex cursor-pointer items-start gap-3 rounded-xl px-3 py-2.5 transition-colors ${
                    index === active
                      ? "bg-paper-deep text-ink"
                      : "text-ink-soft hover:bg-paper-deep hover:text-ink"
                  }`}
                >
                  <MapPin
                    aria-hidden="true"
                    className="mt-0.5 size-4 shrink-0 text-ink-faint"
                  />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-ink">
                      {location.name}
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-ink-faint">
                      {[location.admin1, location.country]
                        .filter(Boolean)
                        .join(", ")}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
