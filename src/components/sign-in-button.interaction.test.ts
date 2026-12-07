// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ social: vi.fn() }));

vi.mock("@/lib/auth-client", () => ({
  authClient: { signIn: { social: mocks.social } },
}));

import { SignInButton } from "./sign-in-button";

beforeEach(() => {
  mocks.social.mockResolvedValue({});
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("SignInButton configuration", () => {
  it("stays disabled and explains the missing setup", () => {
    render(createElement(SignInButton, { configured: false }));

    const button = screen.getByRole("button") as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(screen.getByText(/GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET/)).toBeTruthy();

    fireEvent.click(button);
    button.dispatchEvent(new MouseEvent("click", { bubbles: true }));

    expect(mocks.social).not.toHaveBeenCalled();
  });

  it("hides the setup note when asked", () => {
    render(createElement(SignInButton, { configured: false, showNote: false }));

    expect(screen.queryByText(/GOOGLE_CLIENT_ID/)).toBeNull();
  });

  it("uses a custom label and callback", async () => {
    render(
      createElement(SignInButton, {
        configured: true,
        label: "Sign in to continue",
        callbackURL: "/wardrobe",
      }),
    );

    fireEvent.click(screen.getByRole("button", { name: /Sign in to continue/ }));

    await waitFor(() => {
      expect(mocks.social).toHaveBeenCalledWith({
        provider: "google",
        callbackURL: "/wardrobe",
      });
    });
  });
});

describe("SignInButton request", () => {
  it("shows progress while Google is opening", async () => {
    render(createElement(SignInButton, { configured: true }));

    fireEvent.click(screen.getByRole("button", { name: /Continue with Google/ }));

    expect(await screen.findByRole("button", { name: /Opening Google…/ })).toBeTruthy();
    expect(
      (screen.getByRole("button", { name: /Opening Google…/ }) as HTMLButtonElement)
        .getAttribute("aria-busy"),
    ).toBe("true");
  });

  it("does not start a second request while opening", async () => {
    mocks.social.mockReturnValue(new Promise(() => {}));
    render(createElement(SignInButton, { configured: true }));

    const button = screen.getByRole("button");
    fireEvent.click(button);
    await screen.findByRole("button", { name: /Opening Google…/ });
    fireEvent.click(button);

    expect(mocks.social).toHaveBeenCalledTimes(1);
  });

  it("shows the message the client returned", async () => {
    mocks.social.mockResolvedValueOnce({
      error: { message: "Google is not available right now." },
    });
    render(createElement(SignInButton, { configured: true }));

    fireEvent.click(screen.getByRole("button", { name: /Continue with Google/ }));

    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toBe(
        "Google is not available right now.",
      );
    });
    expect(
      (screen.getByRole("button", { name: /Continue with Google/ }) as HTMLButtonElement)
        .disabled,
    ).toBe(false);
  });

  it("falls back when the client returns no message", async () => {
    mocks.social.mockResolvedValueOnce({ error: {} });
    render(createElement(SignInButton, { configured: true }));

    fireEvent.click(screen.getByRole("button", { name: /Continue with Google/ }));

    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toBe(
        "Google sign-in could not start.",
      );
    });
  });

  it("reports a failed request", async () => {
    mocks.social.mockRejectedValueOnce(new Error("offline"));
    render(createElement(SignInButton, { configured: true }));

    fireEvent.click(screen.getByRole("button", { name: /Continue with Google/ }));

    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toBe(
        "Google sign-in could not start. Try again.",
      );
    });
  });
});
