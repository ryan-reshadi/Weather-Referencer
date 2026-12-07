"use client";

import { useState } from "react";
import { ArrowRight, Loader2 } from "lucide-react";
import { authClient } from "@/lib/auth-client";

export function SignInButton({
  configured,
  callbackURL = "/forecast",
  label = "Continue with Google",
  showNote = true,
}: {
  configured: boolean;
  callbackURL?: string;
  label?: string;
  showNote?: boolean;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function signIn() {
    if (!configured || loading) return;

    setError("");
    setLoading(true);

    try {
      const result = await authClient.signIn.social({
        provider: "google",
        callbackURL,
      });

      if (result.error) {
        setError(result.error.message ?? "Google sign-in could not start.");
        setLoading(false);
      }
    } catch {
      setError("Google sign-in could not start. Try again.");
      setLoading(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={signIn}
        disabled={!configured || loading}
        aria-busy={loading}
        className="pressable inline-flex w-full items-center justify-center gap-2.5 whitespace-nowrap rounded-full bg-ink px-4 py-3.5 text-sm font-semibold text-paper shadow-lift hover:bg-sky-deep disabled:cursor-not-allowed disabled:opacity-55 sm:w-auto sm:px-6"
      >
        {loading ? (
          <Loader2 aria-hidden="true" className="size-4 animate-spin" />
        ) : (
          <GoogleMark />
        )}
        {loading ? "Opening Google…" : label}
        {!loading && <ArrowRight aria-hidden="true" className="size-4" />}
      </button>

      {!configured && showNote && (
        <p className="mt-3 max-w-sm text-xs leading-5 text-ink-faint">
          Google sign-in is not configured in this environment yet. Set
          GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET, then restart the server.
        </p>
      )}

      {error && (
        <p role="alert" className="mt-3 max-w-sm text-xs leading-5 text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

function GoogleMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4">
      <path
        fill="currentColor"
        d="M21.6 12.23c0-.71-.06-1.4-.18-2.07H12v3.92h5.38a4.6 4.6 0 0 1-2 3.02v2.54h3.24c1.9-1.75 2.98-4.33 2.98-7.41Z"
      />
      <path
        fill="currentColor"
        d="M12 22c2.7 0 4.96-.9 6.62-2.36l-3.24-2.54c-.9.6-2.05.96-3.38.96-2.6 0-4.8-1.76-5.59-4.12H3.06v2.62A10 10 0 0 0 12 22Z"
      />
      <path
        fill="currentColor"
        d="M6.41 13.94A6 6 0 0 1 6.1 12c0-.67.11-1.32.31-1.94V7.44H3.06A10 10 0 0 0 2 12c0 1.64.39 3.2 1.06 4.56l3.35-2.62Z"
      />
      <path
        fill="currentColor"
        d="M12 5.94c1.47 0 2.79.5 3.82 1.5l2.88-2.88A9.64 9.64 0 0 0 12 2a10 10 0 0 0-8.94 5.44l3.35 2.62C7.2 7.7 9.4 5.94 12 5.94Z"
      />
    </svg>
  );
}
