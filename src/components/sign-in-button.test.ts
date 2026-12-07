import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth-client", () => ({
  authClient: { signIn: { social: vi.fn() } },
}));

import { SignInButton } from "./sign-in-button";

describe("SignInButton", () => {
  it("disables sign-in and explains missing configuration", () => {
    const html = renderToStaticMarkup(
      createElement(SignInButton, { configured: false }),
    );

    expect(html).toContain("Continue with Google");
    expect(html).toMatch(/<button[^>]*\sdisabled=""/);
    expect(html).toContain("Google sign-in is not configured");
  });

  it("can hide the configuration note without enabling the button", () => {
    const html = renderToStaticMarkup(
      createElement(SignInButton, {
        configured: false,
        showNote: false,
        label: "Sign in",
      }),
    );

    expect(html).toContain("Sign in");
    expect(html).toMatch(/<button[^>]*\sdisabled=""/);
    expect(html).not.toContain("Google sign-in is not configured");
  });

  it("renders an enabled custom label when Google is configured", () => {
    const html = renderToStaticMarkup(
      createElement(SignInButton, {
        configured: true,
        label: "Start with Google",
      }),
    );

    expect(html).toContain("Start with Google");
    expect(html).not.toMatch(/<button[^>]*\sdisabled=""/);
    expect(html).not.toContain("Google sign-in is not configured");
    expect(html).toContain('aria-busy="false"');
  });
});
