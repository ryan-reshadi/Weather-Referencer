/**
 * Better Auth reports a failed OAuth round-trip by redirecting to
 * `/?error=<code>` (`onAPIError.errorURL` in the auth config sends it there in
 * every environment). These codes are terse and some are cryptic, so the
 * landing page turns them into a sentence a visitor can act on.
 */
const MESSAGES: Record<string, string> = {
  access_denied: "Google sign-in was cancelled. Nothing changed on your account.",
  account_already_linked_to_different_user:
    "That Google account is already connected to a different Weather Referencer account.",
  account_not_linked:
    "An account with this email already exists but is not connected to Google. Sign in with your password to reach it.",
  email_does_not_match:
    "The Google account's email did not match the account it was connecting to.",
  email_not_found:
    "Google did not share an email address, so there was no account to sign in to.",
  email_not_verified:
    "Google did not confirm that email address, so sign-in was stopped.",
  internal_server_error: "Sign-in failed on our side. Try again in a moment.",
  invalid_code: "That Google sign-in expired. Try again from this page.",
  issuer_mismatch: "Google's response could not be verified. Try again.",
  issuer_missing: "Google's response could not be verified. Try again.",
  no_code: "Google sign-in did not finish. Try again from this page.",
  nonce_binding_missing: "Google's response could not be verified. Try again.",
  oauth_provider_not_found: "Google sign-in is not available in this deployment.",
  state_mismatch: "That sign-in link expired. Try again from this page.",
  state_not_found: "That sign-in link expired. Try again from this page.",
  state_security_mismatch: "That sign-in link expired. Try again from this page.",
  unable_to_get_user_info: "Google did not share your account details. Try again.",
  unable_to_link_account:
    "Google could not be connected to your account. Sign in with your password instead.",
};

const FALLBACK =
  "Sign-in with Google did not complete. Try again, or use your email and password.";

/** The message for an `?error=` code, or `null` when the visitor did not fail. */
export function oauthErrorMessage(code?: string | null) {
  if (!code) return null;

  return MESSAGES[code] ?? FALLBACK;
}
