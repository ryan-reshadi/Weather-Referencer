"use client";

import { useFormStatus } from "react-dom";

export function SettingsSubmitButton() {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      aria-live="polite"
      className="pressable rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-paper hover:bg-sky-deep disabled:cursor-not-allowed disabled:opacity-60"
    >
      {pending ? "Saving…" : "Save preference"}
    </button>
  );
}
