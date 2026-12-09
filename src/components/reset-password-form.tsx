"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { validatePassword } from "@/lib/credentials";
import {
  AUTH_ERROR_CLASS,
  AUTH_INPUT_CLASS,
  AUTH_LINK_CLASS,
  AUTH_NOTE_CLASS,
  AUTH_SUBMIT_CLASS,
} from "@/components/auth-styles";

export function ResetPasswordForm({
  token,
  next,
}: {
  token: string;
  next: string;
}) {
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (pending) return;

    const issue = validatePassword(password);

    if (issue) {
      setError(issue.message);
      return;
    }

    if (password !== confirmation) {
      setError("The passwords do not match.");
      return;
    }

    setError("");
    setPending(true);

    try {
      const result = await authClient.resetPassword({
        newPassword: password,
        token,
      });

      if (result.error) {
        const code = (result.error as { code?: string }).code;

        setError(
          code === "INVALID_TOKEN"
            ? "That reset link is no longer valid. Request a new one."
            : result.error.message?.trim() ||
                "The password could not be changed. Try again.",
        );
        setPending(false);
        return;
      }

      setDone(true);
      setPending(false);
    } catch {
      setError("The password could not be changed. Try again.");
      setPending(false);
    }
  }

  if (done) {
    return (
      <div role="status">
        <p className="text-sm leading-6 text-ink-soft">
          Your password is changed. Sign in with the new one to continue.
        </p>
        <p className="mt-4 text-sm">
          <Link href={`/?next=${encodeURIComponent(next)}`} className={AUTH_LINK_CLASS}>
            Sign in
          </Link>
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <label
        htmlFor="new-password"
        className="text-xs font-semibold text-ink-soft"
      >
        New password
      </label>
      <input
        id="new-password"
        name="new-password"
        type="password"
        autoComplete="new-password"
        required
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        disabled={pending}
        className={AUTH_INPUT_CLASS}
      />

      <label
        htmlFor="confirm-password"
        className="mt-4 block text-xs font-semibold text-ink-soft"
      >
        Confirm new password
      </label>
      <input
        id="confirm-password"
        name="confirm-password"
        type="password"
        autoComplete="new-password"
        required
        value={confirmation}
        onChange={(event) => setConfirmation(event.target.value)}
        disabled={pending}
        className={AUTH_INPUT_CLASS}
      />

      <button
        type="submit"
        disabled={pending}
        aria-busy={pending}
        className={`${AUTH_SUBMIT_CLASS} mt-5`}
      >
        {pending && <Loader2 aria-hidden="true" className="size-4 animate-spin" />}
        {pending ? "Saving…" : "Set new password"}
      </button>

      {error && (
        <p role="alert" className={AUTH_ERROR_CLASS}>
          {error}
        </p>
      )}

      <p className={AUTH_NOTE_CLASS}>
        Need a new link?{" "}
        <Link
          href={`/forgot-password?next=${encodeURIComponent(next)}`}
          className={AUTH_LINK_CLASS}
        >
          Request another one
        </Link>
        .
      </p>
    </form>
  );
}
