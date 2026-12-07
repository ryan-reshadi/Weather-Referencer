import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push, refresh: mocks.refresh }),
}));
vi.mock("@/lib/auth-client", () => ({
  authClient: {
    signIn: { email: vi.fn() },
    signUp: { email: vi.fn() },
  },
}));

import { AuthForm } from "./auth-form";

function renderForm(callbackURL?: string) {
  return renderToStaticMarkup(createElement(AuthForm, { callbackURL }));
}

describe("AuthForm", () => {
  it("renders labelled email and password fields", () => {
    const html = renderForm();

    expect(html).toContain('for="auth-email"');
    expect(html).toContain('id="auth-email"');
    expect(html).toContain('type="email"');
    expect(html).toMatch(/autocomplete="email"/i);
    expect(html).toContain('for="auth-password"');
    expect(html).toContain('id="auth-password"');
    expect(html).toContain('type="password"');
    expect(html).toMatch(/autocomplete="current-password"/i);
    expect(html).toMatch(/minlength="8"/i);
  });

  it("starts in sign-in mode with an enabled submit button", () => {
    const html = renderForm();
    const submit =
      html.match(/<button[^>]*type="submit"[^>]*>(.*?)<\/button>/)?.[0] ?? "";

    expect(html).toContain('aria-label="Sign in or create an account"');
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
    expect(html).toContain("New here? Choose Create account above.");
    expect(submit).toContain("Sign in");
    expect(submit).not.toContain('disabled=""');
    expect(submit).toContain('aria-busy="false"');
  });

  it("offers the create-account mode behind its own toggle", () => {
    const html = renderForm();

    expect(html).toContain("Create account");
    expect(html).toContain('aria-pressed="false"');
    expect(html).not.toContain("There is no password reset yet");
  });
});
