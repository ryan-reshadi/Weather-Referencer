"use client";

import { AlertTriangle } from "lucide-react";

export default function AppError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="surface mx-auto mt-10 max-w-xl p-7 text-center">
      <span className="mx-auto grid size-11 place-items-center rounded-full border border-line bg-paper text-danger">
        <AlertTriangle aria-hidden="true" className="size-5" />
      </span>
      <h1 className="mt-4 text-2xl font-semibold tracking-[-0.035em]">
        Something went sideways.
      </h1>
      <p className="mt-2 text-sm leading-6 text-ink-soft">
        The page could not finish loading. Your wardrobe is safe — try again.
      </p>
      <button
        type="button"
        onClick={reset}
        className="pressable mt-5 rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-paper hover:bg-sky-deep"
      >
        Try again
      </button>
    </div>
  );
}
