import { describe, expect, it } from "vitest";
import {
  authErrorMessage,
  displayNameFromEmail,
  MIN_PASSWORD_LENGTH,
  validateCredentials,
} from "./credentials";

describe("validateCredentials", () => {
  it("requires an email address", () => {
    expect(validateCredentials({ email: "   ", password: "longenough" })).toEqual({
      field: "email",
      message: "Enter your email address.",
    });
  });

  it("rejects a malformed email address", () => {
    expect(
      validateCredentials({ email: "not-an-email", password: "longenough" }),
    ).toEqual({
      field: "email",
      message: "That email address does not look right.",
    });
  });

  it("requires a password", () => {
    expect(validateCredentials({ email: "a@b.co", password: "" })).toEqual({
      field: "password",
      message: "Enter your password.",
    });
  });

  it("enforces the shared minimum length", () => {
    const short = "a".repeat(MIN_PASSWORD_LENGTH - 1);

    expect(validateCredentials({ email: "a@b.co", password: short })).toEqual({
      field: "password",
      message: `Use at least ${MIN_PASSWORD_LENGTH} characters.`,
    });
    expect(
      validateCredentials({
        email: "a@b.co",
        password: "a".repeat(MIN_PASSWORD_LENGTH),
      }),
    ).toBeNull();
  });

  it("accepts a trimmed, well-formed pair", () => {
    expect(
      validateCredentials({
        email: "  owner@example.com ",
        password: "a long enough passphrase",
      }),
    ).toBeNull();
  });
});

describe("displayNameFromEmail", () => {
  it("turns separators into a readable name", () => {
    expect(displayNameFromEmail("ryan.reshadi@example.com")).toBe("Ryan Reshadi");
    expect(displayNameFromEmail("ada_lovelace@example.com")).toBe("Ada Lovelace");
    expect(displayNameFromEmail("sam-lane@example.com")).toBe("Sam Lane");
  });

  it("keeps a single-word local part", () => {
    expect(displayNameFromEmail("owner@example.com")).toBe("Owner");
  });

  it("falls back when the local part has no letters", () => {
    expect(displayNameFromEmail("@example.com")).toBe("Wardrobe owner");
  });

  it("caps the display name length", () => {
    const name = displayNameFromEmail(`${"a.".repeat(60)}@example.com`);

    expect(name.length).toBeLessThanOrEqual(60);
  });
});

describe("authErrorMessage", () => {
  it("passes the server message through, trimmed", () => {
    expect(
      authErrorMessage(
        { message: "  User already exists. Use another email.  " },
        "signUp",
      ),
    ).toBe("User already exists. Use another email.");
    expect(
      authErrorMessage({ message: "Email or password is incorrect." }, "signIn"),
    ).toBe("Email or password is incorrect.");
  });

  it("falls back to mode-specific copy when there is no message", () => {
    expect(authErrorMessage({}, "signUp")).toBe(
      "Account could not be created. Try again.",
    );
    expect(authErrorMessage({ message: "   " }, "signIn")).toBe(
      "Sign-in could not be completed. Try again.",
    );
  });
});
