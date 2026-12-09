"use client";

import { useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { validateEmail } from "@/lib/credentials";
import {
  AUTH_ERROR_CLASS,
  AUTH_INPUT_CLASS,
  AUTH_NOTE_CLASS,
  AUTH_SUBMIT_CLASS,
} from "@/components/auth-styles";

const UNIFORM_REPLY =
  "If that address needs a verification link, we sent one. Check your inbox.";

export function ResendVerificationForm({
  defaultEmail,
  next,
}: {
  defaultEmail?: string;
  next: string;
}) {
  const [email, setEmail] = useState(defaultEmail ?? "");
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
      const result = await authClient.sendVerificationEmail({
        email: email.trim(),
        callbackURL: `/verify-email?next=${encodeURIComponent(next)}`,
      });

      if (result.error) {
        const status = (result.error as { status?: number }).status;

        setError(
          status === 429
            ? "Too many attempts. Try again in a moment."
            : "The link could not be sent. Try again.",
        );
        setPending(false);
        return;
      }

      setSent(true);
      setPending(false);
    } catch {
      setError("The link could not be sent. Try again.");
      setPending(false);
    }
  }

  if (sent) {
    return (
      <div role="status">
        <p className="text-sm leading-6 text-ink-soft">{UNIFORM_REPLY}</p>
        <p className={AUTH_NOTE_CLASS}>
          The link works for one hour. Only the newest link is needed.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <label
        htmlFor="verify-email"
        className="text-xs font-semibold text-ink-soft"
      >
        Email
      </label>
      <input
        id="verify-email"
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
        {pending ? "Sending…" : "Send a new link"}
      </button>

      {error && (
        <p role="alert" className={AUTH_ERROR_CLASS}>
          {error}
        </p>
      )}
    </form>
  );
}
