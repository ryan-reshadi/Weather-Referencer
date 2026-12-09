export const MIN_PASSWORD_LENGTH = 8;

export type AuthMode = "signIn" | "signUp";

export type CredentialIssue = {
  field: "email" | "password";
  message: string;
};

export type AuthError = {
  message?: string;
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateEmail(email: string): CredentialIssue | null {
  const trimmed = email.trim();

  if (!trimmed) {
    return { field: "email", message: "Enter your email address." };
  }

  if (!EMAIL_PATTERN.test(trimmed)) {
    return { field: "email", message: "That email address does not look right." };
  }

  return null;
}

export function validatePassword(password: string): CredentialIssue | null {
  if (!password) {
    return { field: "password", message: "Enter your password." };
  }

  if (password.length < MIN_PASSWORD_LENGTH) {
    return {
      field: "password",
      message: `Use at least ${MIN_PASSWORD_LENGTH} characters.`,
    };
  }

  return null;
}

export function validateCredentials({
  email,
  password,
}: {
  email: string;
  password: string;
}): CredentialIssue | null {
  return validateEmail(email) ?? validatePassword(password);
}

/** Turns an email local part into the display name Better Auth requires. */
export function displayNameFromEmail(email: string) {
  const [local = ""] = email.trim().split("@");
  const words = local.split(/[._-]+/).filter(Boolean);

  if (words.length === 0) {
    return "Wardrobe owner";
  }

  return words
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ")
    .slice(0, 60);
}

/**
 * Better Auth returns ready-to-read messages and the browser client drops error
 * codes, so the server text is preferred and only the silence needs a fallback.
 */
export function authErrorMessage(error: AuthError, mode: AuthMode) {
  const message = error.message?.trim();

  if (message) {
    return message;
  }

  return mode === "signUp"
    ? "Account could not be created. Try again."
    : "Sign-in could not be completed. Try again.";
}
