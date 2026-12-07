"use client";

import { useActionState } from "react";
import { Bookmark, Check, Loader2 } from "lucide-react";
import {
  saveLocation,
  type SavedLocationActionState,
} from "@/lib/actions/saved-locations";

const INITIAL_STATE: SavedLocationActionState = { ok: false };

export function SaveLocationButton({
  latitude,
  longitude,
  label,
  alreadySaved,
}: {
  latitude: number;
  longitude: number;
  label: string;
  alreadySaved: boolean;
}) {
  const [state, formAction, pending] = useActionState(
    saveLocation,
    INITIAL_STATE,
  );
  const saved = alreadySaved || state.ok;

  return (
    <div className="flex flex-col items-end gap-1.5">
      <form action={formAction}>
        <input type="hidden" name="lat" value={String(latitude)} />
        <input type="hidden" name="lon" value={String(longitude)} />
        <input type="hidden" name="label" value={label} />
        <button
          type="submit"
          disabled={saved || pending}
          aria-live="polite"
          className={`pressable inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold ${
            saved
              ? "border-line bg-paper-deep text-ink"
              : "border-line bg-paper-raised text-ink-soft hover:border-line-strong hover:bg-paper-deep hover:text-ink"
          } disabled:cursor-default`}
        >
          {saved ? (
            <Check aria-hidden="true" className="size-3.5 text-rain" />
          ) : pending ? (
            <Loader2 aria-hidden="true" className="size-3.5 animate-spin" />
          ) : (
            <Bookmark aria-hidden="true" className="size-3.5" />
          )}
          {saved ? "Saved" : pending ? "Saving…" : "Save this place"}
        </button>
      </form>

      {!state.ok && state.message && (
        <p role="alert" className="text-right text-xs text-danger">
          {state.message}
        </p>
      )}
    </div>
  );
}
