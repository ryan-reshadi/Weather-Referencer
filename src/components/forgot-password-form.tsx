"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { validateEmail } from "@/lib/credentials";
import {
  AUTH_ERROR_CLASS,
  AUTH_INPUT_CLASS,
  AUTH_LINK_CLASS,
  AUTH_NOTE_CLASS,
  AUTH_SUBMIT_CLASS,
} from "@/components/auth-styles";

const SENT_MESSAGE = "If an account exists for that address, we sent a link to choose a new password.";

export function ForgotPasswordForm({ next }: { next: string }) {
  const [email, setEmail] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (pending) return;

    const issue = validateEmail(email);

    if (issue) {
      setError(issue.message);
      return;
    }

    setError("");
    setPending(true);

    try {
      const result = await authClient.requestPasswordReset({
        email: email.trim(),
        redirectTo: `/reset-password?next=${encodeURIComponent(next)}`,
      });

      if (result.error) {
        const status = (result.error as { status?: number }).status;

        setError(
          status === 429
            ? "Too many attempts. Try again in a moment."
            : "The reset request could not be sent. Try again.",
        );
        setPending(false);
        return;
      }

      setSent(true);
      setPending(false);
    } catch {
      setError("The reset request could not be sent. Try again.");
      setPending(false);
    }
  }

  if (sent) {
    return (
      <div role="status">
        <p className="text-sm leading-6 text-ink-soft">{SENT_MESSAGE}</p>
        <p className={AUTH_NOTE_CLASS}>
          The link works for one hour. Check the spam folder if it does not
          arrive.
        </p>
        <p className="mt-4 text-sm">
          <Link href={`/?next=${encodeURIComponent(next)}`} className={AUTH_LINK_CLASS}>
            Back to sign in
          </Link>
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <label
        htmlFor="forgot-email"
        className="text-xs font-semibold text-ink-soft"
      >
        Email
      </label>
      <input
        id="forgot-email"
        name="email"
        type="email"
        autoComplete="email"
        inputMode="email"
        required
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        disabled={pending}
        placeholder="you@example.com"
        className={AUTH_INPUT_CLASS}
      />

      <button
        type="submit"
        disabled={pending}
        aria-busy={pending}
        className={`${AUTH_SUBMIT_CLASS} mt-5`}
      >
        {pending && <Loader2 aria-hidden="true" className="size-4 animate-spin" />}
        {pending ? "Sending…" : "Send reset link"}
      </button>

      {error && (
        <p role="alert" className={AUTH_ERROR_CLASS}>
          {error}
        </p>
      )}

      <p className={AUTH_NOTE_CLASS}>
        We never say whether an address is registered. The reply is the same
        either way.
      </p>
    </form>
  );
}
