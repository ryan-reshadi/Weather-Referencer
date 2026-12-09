"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import {
  authErrorMessage,
  displayNameFromEmail,
  MIN_PASSWORD_LENGTH,
  validateCredentials,
  type AuthMode,
} from "@/lib/credentials";

const INPUT_CLASS =
  "mt-2 h-11 w-full rounded-xl border border-line bg-paper px-3.5 text-sm text-ink placeholder:text-ink-faint focus:border-line-strong focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-60";

const SUBMIT_CLASS =
  "pressable inline-flex w-full items-center justify-center gap-2 rounded-full bg-ink px-4 py-3 text-sm font-semibold text-paper shadow-lift hover:bg-sky-deep disabled:cursor-not-allowed disabled:opacity-60";

/**
 * Sign-up answers the same way for a new and a taken address, so a failed
 * follow-up sign-in must not explain which one happened. This reads exactly
 * like the sign-in error and reveals nothing.
 */
const GENERIC_SIGN_IN_ERROR = "Email or password is incorrect.";

const MODES: { value: AuthMode; label: string }[] = [
  { value: "signIn", label: "Sign in" },
  { value: "signUp", label: "Create account" },
];

export function AuthForm({ callbackURL = "/forecast" }: { callbackURL?: string }) {
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>("signIn");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  function switchMode(next: AuthMode) {
    if (next === mode || pending) return;

    setMode(next);
    setError("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (pending) return;

    const issue = validateCredentials({ email, password });

    if (issue) {
      setError(issue.message);
      return;
    }

    setError("");
    setPending(true);

    try {
      const credentials = { email: email.trim(), password };

      if (mode === "signUp") {
        const created = await authClient.signUp.email({
          ...credentials,
          name: displayNameFromEmail(credentials.email),
        });

        if (created.error) {
          setError(authErrorMessage(created.error, mode));
          setPending(false);
          return;
        }

        // Sign-up no longer starts a session, because a session would tell a
        // duplicate address apart from a new one. Open the new account here.
        const opened = await authClient.signIn.email(credentials);

        if (opened.error) {
          // The account exists either way; do not blame the password when the
          // real answer was a rate limit.
          const throttled =
            (opened.error as { status?: number }).status === 429;

          setError(
            throttled
              ? "Too many attempts. Try again in a moment."
              : GENERIC_SIGN_IN_ERROR,
          );
          setPending(false);
          return;
        }
      } else {
        const result = await authClient.signIn.email(credentials);

        if (result.error) {
          setError(authErrorMessage(result.error, mode));
          setPending(false);
          return;
        }
      }

      router.push(callbackURL);
      router.refresh();
    } catch {
      setError(
        mode === "signUp"
          ? "Account could not be created. Try again."
          : "Sign-in could not be completed. Try again.",
      );
      setPending(false);
    }
  }

  const submittingLabel =
    mode === "signUp" ? "Creating account…" : "Signing in…";
  const idleLabel = mode === "signUp" ? "Create account" : "Sign in";

  return (
    <div>
      <div
        role="group"
        aria-label="Sign in or create an account"
        className="flex rounded-full border border-line bg-paper-deep p-1 text-xs font-semibold"
      >
        {MODES.map((option) => {
          const active = option.value === mode;

          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={active}
              onClick={() => switchMode(option.value)}
              disabled={pending}
              className={`pressable flex-1 rounded-full px-3 py-2 transition-colors ${
                active
                  ? "bg-paper text-ink shadow-soft"
                  : "text-ink-soft hover:text-ink"
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>

      <form onSubmit={submit} noValidate className="mt-5">
        <label htmlFor="auth-email" className="text-xs font-semibold text-ink-soft">
          Email
        </label>
        <input
          id="auth-email"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          disabled={pending}
          placeholder="you@example.com"
          className={INPUT_CLASS}
        />

        <label
          htmlFor="auth-password"
          className="mt-4 block text-xs font-semibold text-ink-soft"
        >
          Password
        </label>
        <input
          id="auth-password"
          name="password"
          type="password"
          autoComplete={mode === "signUp" ? "new-password" : "current-password"}
          required
          minLength={MIN_PASSWORD_LENGTH}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          disabled={pending}
          className={INPUT_CLASS}
        />

        <button
          type="submit"
          disabled={pending}
          aria-busy={pending}
          className={`${SUBMIT_CLASS} mt-5`}
        >
          {pending && <Loader2 aria-hidden="true" className="size-4 animate-spin" />}
          {pending ? submittingLabel : idleLabel}
        </button>
      </form>

      {error && (
        <p role="alert" className="mt-3 text-xs leading-5 text-danger">
          {error}
        </p>
      )}

      <p className="mt-3 text-[0.7rem] leading-5 text-ink-faint">
        {mode === "signUp"
          ? `At least ${MIN_PASSWORD_LENGTH} characters. There is no password reset yet, so keep it somewhere safe.`
          : "New here? Choose Create account above."}
      </p>
    </div>
  );
}
