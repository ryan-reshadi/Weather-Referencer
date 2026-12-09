// @vitest-environment jsdom
import { createElement } from "react";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requestReset: vi.fn(),
  reset: vi.fn(),
  sendVerification: vi.fn(),
}));

vi.mock("@/lib/auth-client", () => ({
  authClient: {
    requestPasswordReset: mocks.requestReset,
    resetPassword: mocks.reset,
    sendVerificationEmail: mocks.sendVerification,
  },
}));

import { ForgotPasswordForm } from "./forgot-password-form";
import { ResetPasswordForm } from "./reset-password-form";
import { ResendVerificationForm } from "./resend-verification-form";

beforeEach(() => {
  mocks.requestReset.mockResolvedValue({});
  mocks.reset.mockResolvedValue({});
  mocks.sendVerification.mockResolvedValue({});
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("ForgotPasswordForm", () => {
  it("asks for a link and gives the same reply for any address", async () => {
    render(createElement(ForgotPasswordForm, { next: "/forecast" }));

    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: " person@example.com " },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send reset link" }));

    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toContain(
        "If an account exists",
      );
    });
    expect(mocks.requestReset).toHaveBeenCalledWith({
      email: "person@example.com",
      redirectTo: "/reset-password?next=%2Fforecast",
    });
  });

  it("rejects a malformed address without calling the API", () => {
    render(createElement(ForgotPasswordForm, { next: "/forecast" }));

    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "not-an-email" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send reset link" }));

    expect(screen.getByRole("alert").textContent).toBe(
      "That email address does not look right.",
    );
    expect(mocks.requestReset).not.toHaveBeenCalled();
  });

  it("reports a throttled request", async () => {
    mocks.requestReset.mockResolvedValueOnce({ error: { status: 429 } });
    render(createElement(ForgotPasswordForm, { next: "/forecast" }));

    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "person@example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send reset link" }));

    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toBe(
        "Too many attempts. Try again in a moment.",
      );
    });
  });
});

describe("ResetPasswordForm", () => {
  function fill(password: string, confirmation: string) {
    fireEvent.change(screen.getByLabelText("New password"), {
      target: { value: password },
    });
    fireEvent.change(screen.getByLabelText("Confirm new password"), {
      target: { value: confirmation },
    });
  }

  it("requires the two entries to match", () => {
    render(createElement(ResetPasswordForm, { token: "token-1", next: "/forecast" }));

    fill("password123", "password124");
    fireEvent.click(screen.getByRole("button", { name: "Set new password" }));

    expect(screen.getByRole("alert").textContent).toBe(
      "The passwords do not match.",
    );
    expect(mocks.reset).not.toHaveBeenCalled();
  });

  it("sets the new password with the token and links back to sign in", async () => {
    render(createElement(ResetPasswordForm, { token: "token-1", next: "/forecast" }));

    fill("password123", "password123");
    fireEvent.click(screen.getByRole("button", { name: "Set new password" }));

    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toContain(
        "Your password is changed.",
      );
    });
    expect(mocks.reset).toHaveBeenCalledWith({
      newPassword: "password123",
      token: "token-1",
    });
    expect(
      screen.getByRole("link", { name: "Sign in" }).getAttribute("href"),
    ).toBe("/?next=%2Fforecast");
  });

  it("explains a token that is no longer valid", async () => {
    mocks.reset.mockResolvedValueOnce({ error: { code: "INVALID_TOKEN" } });
    render(createElement(ResetPasswordForm, { token: "token-1", next: "/forecast" }));

    fill("password123", "password123");
    fireEvent.click(screen.getByRole("button", { name: "Set new password" }));

    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toContain(
        "no longer valid",
      );
    });
  });
});

describe("ResendVerificationForm", () => {
  it("sends a link and gives the uniform reply", async () => {
    render(
      createElement(ResendVerificationForm, {
        defaultEmail: "person@example.com",
        next: "/forecast",
      }),
    );

    fireEvent.click(screen.getByRole("button", { name: "Send a new link" }));

    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toContain(
        "If that address needs a verification link",
      );
    });
    expect(mocks.sendVerification).toHaveBeenCalledWith({
      email: "person@example.com",
      callbackURL: "/verify-email?next=%2Fforecast",
    });
  });

  it("reports a throttled request without naming the address", async () => {
    mocks.sendVerification.mockResolvedValueOnce({ error: { status: 429 } });
    render(
      createElement(ResendVerificationForm, {
        defaultEmail: "person@example.com",
        next: "/forecast",
      }),
    );

    fireEvent.click(screen.getByRole("button", { name: "Send a new link" }));

    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toBe(
        "Too many attempts. Try again in a moment.",
      );
    });
    expect(screen.getByRole("alert").textContent).not.toContain(
      "person@example.com",
    );
  });
});
