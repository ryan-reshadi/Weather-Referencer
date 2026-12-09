"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { oauthErrorMessage } from "@/lib/oauth-errors";

const FALLBACK = "Google could not be connected. Try again.";

/**
 * Connecting Google is now an explicit, signed-in action. Sign-in no longer
 * links a provider identity to an existing account by email match, so this is
 * the one way to attach Google to an account that started with a password.
 */
export function ConnectGoogleButton({ linked }: { linked: boolean }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  if (linked) {
    return (
      <p className="text-sm leading-6 text-ink-soft">
        Google is connected to this account. You can sign in with either Google
        or your password.
      </p>
    );
  }

  async function connect() {
    if (pending) return;

    setError("");
    setPending(true);

    try {
      const result = await authClient.linkSocial({
        provider: "google",
        callbackURL: "/settings",
        // A failure at Google's consent screen comes back to this page, which
        // shows the reason instead of dropping the visitor on the forecast.
        errorCallbackURL: "/settings",
      });

      // On success the client follows the provider URL and this page is
      // replaced, so only a failure needs to settle the button.
      if (result.error) {
        const code = (result.error as { code?: string }).code;

        setError(
          oauthErrorMessage(code) ?? result.error.message ?? FALLBACK,
        );
        setPending(false);
      }
    } catch {
      setError(FALLBACK);
      setPending(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={connect}
        disabled={pending}
        aria-busy={pending}
        className="pressable inline-flex items-center justify-center gap-2 rounded-full border border-line px-5 py-2.5 text-sm font-semibold text-ink-soft hover:border-line-strong hover:bg-paper-deep hover:text-ink disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending && <Loader2 aria-hidden="true" className="size-4 animate-spin" />}
        {pending ? "Opening Google…" : "Connect Google"}
      </button>

      {error && (
        <p role="alert" className="mt-3 text-xs leading-5 text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
