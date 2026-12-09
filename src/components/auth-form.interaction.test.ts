// @vitest-environment jsdom
import { createElement } from "react";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  refresh: vi.fn(),
  signInEmail: vi.fn(),
  signUpEmail: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push, refresh: mocks.refresh }),
}));
vi.mock("@/lib/auth-client", () => ({
  authClient: {
    signIn: { email: mocks.signInEmail },
    signUp: { email: mocks.signUpEmail },
  },
}));

import { AuthForm } from "./auth-form";

function toggle(name: string) {
  return within(
    screen.getByRole("group", { name: "Sign in or create an account" }),
  ).getByRole("button", { name });
}

function submitButton() {
  const button = document.querySelector<HTMLButtonElement>('button[type="submit"]');
  if (!button) throw new Error("submit button not rendered");
  return button;
}

function fill(email: string, password: string) {
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: email } });
  fireEvent.change(screen.getByLabelText("Password"), {
    target: { value: password },
  });
}

beforeEach(() => {
  mocks.signInEmail.mockResolvedValue({});
  mocks.signUpEmail.mockResolvedValue({});
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("AuthForm modes", () => {
  it("switches to creating an account and back", () => {
    render(createElement(AuthForm));

    expect(toggle("Sign in").getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(toggle("Create account"));

    expect(toggle("Create account").getAttribute("aria-pressed")).toBe("true");
    expect(submitButton().textContent).toBe("Create account");
    expect(screen.getByText(/At least 8 characters\./)).toBeTruthy();
    expect(
      (screen.getByLabelText("Password") as HTMLInputElement).autocomplete,
    ).toBe("new-password");

    fireEvent.click(toggle("Sign in"));

    expect(submitButton().textContent).toBe("Sign in");
    expect(screen.getByText("New here? Choose Create account above.")).toBeTruthy();
  });

  it("keeps the message when the active mode is clicked again", () => {
    render(createElement(AuthForm));
    fireEvent.click(submitButton());

    expect(screen.getByRole("alert").textContent).toBe("Enter your email address.");

    fireEvent.click(toggle("Sign in"));

    expect(screen.getByRole("alert").textContent).toBe("Enter your email address.");
  });
});

describe("AuthForm validation", () => {
  it("reports a missing email", () => {
    render(createElement(AuthForm));

    fireEvent.click(submitButton());

    expect(screen.getByRole("alert").textContent).toBe("Enter your email address.");
    expect(mocks.signInEmail).not.toHaveBeenCalled();
  });

  it("reports a malformed email", () => {
    render(createElement(AuthForm));

    fill("not-an-email", "password123");
    fireEvent.click(submitButton());

    expect(screen.getByRole("alert").textContent).toBe(
      "That email address does not look right.",
    );
  });

  it("reports a short password", () => {
    render(createElement(AuthForm));

    fill("person@example.com", "short");
    fireEvent.click(submitButton());

    expect(screen.getByRole("alert").textContent).toBe("Use at least 8 characters.");
    expect(mocks.signInEmail).not.toHaveBeenCalled();
  });
});

describe("AuthForm sign in", () => {
  it("signs in with trimmed credentials and continues to the forecast", async () => {
    render(createElement(AuthForm));

    fill(" person@example.com ", "password123");
    fireEvent.click(submitButton());

    await waitFor(() => {
      expect(mocks.push).toHaveBeenCalledWith("/forecast");
    });
    expect(mocks.signInEmail).toHaveBeenCalledWith({
      email: "person@example.com",
      password: "password123",
    });
    expect(mocks.refresh).toHaveBeenCalled();
  });

  it("continues to a custom callback", async () => {
    render(createElement(AuthForm, { callbackURL: "/wardrobe" }));

    fill("person@example.com", "password123");
    fireEvent.click(submitButton());

    await waitFor(() => {
      expect(mocks.push).toHaveBeenCalledWith("/wardrobe");
    });
  });

  it("shows the message the server returned", async () => {
    mocks.signInEmail.mockResolvedValueOnce({
      error: { message: "Invalid email or password." },
    });
    render(createElement(AuthForm));

    fill("person@example.com", "password123");
    fireEvent.click(submitButton());

    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toBe(
        "Invalid email or password.",
      );
    });
    expect(submitButton().disabled).toBe(false);
  });

  it("falls back when the server says nothing", async () => {
    mocks.signInEmail.mockResolvedValueOnce({ error: {} });
    render(createElement(AuthForm));

    fill("person@example.com", "password123");
    fireEvent.click(submitButton());

    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toBe(
        "Sign-in could not be completed. Try again.",
      );
    });
  });

  it("reports a failed request", async () => {
    mocks.signInEmail.mockRejectedValueOnce(new Error("offline"));
    render(createElement(AuthForm));

    fill("person@example.com", "password123");
    fireEvent.click(submitButton());

    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toBe(
        "Sign-in could not be completed. Try again.",
      );
    });
  });
});

describe("AuthForm sign up", () => {
  it("derives a display name from the email", async () => {
    render(createElement(AuthForm));

    fireEvent.click(toggle("Create account"));
    fill("ada.lovelace@example.com", "password123");
    fireEvent.click(submitButton());

    await waitFor(() => {
      expect(mocks.signUpEmail).toHaveBeenCalledWith({
        email: "ada.lovelace@example.com",
        password: "password123",
        name: "Ada Lovelace",
      });
    });
    expect(mocks.push).toHaveBeenCalledWith("/forecast");
  });

  it("opens the new account with the same credentials", async () => {
    render(createElement(AuthForm));

    fireEvent.click(toggle("Create account"));
    fill(" person@example.com ", "password123");
    fireEvent.click(submitButton());

    await waitFor(() => {
      expect(mocks.push).toHaveBeenCalledWith("/forecast");
    });
    expect(mocks.signUpEmail).toHaveBeenCalledWith({
      email: "person@example.com",
      password: "password123",
      name: "Person",
    });
    expect(mocks.signInEmail).toHaveBeenCalledWith({
      email: "person@example.com",
      password: "password123",
    });
  });

  it("never says an address is taken when the follow-up sign-in fails", async () => {
    mocks.signInEmail.mockResolvedValueOnce({
      error: { message: "Invalid email or password." },
    });
    render(createElement(AuthForm));

    fireEvent.click(toggle("Create account"));
    fill("person@example.com", "password123");
    fireEvent.click(submitButton());

    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toBe(
        "Email or password is incorrect.",
      );
    });
    expect(screen.getByRole("alert").textContent).not.toMatch(/exists|taken/i);
    expect(mocks.push).not.toHaveBeenCalled();
    expect(submitButton().disabled).toBe(false);
  });

  it("does not blame the password when the follow-up sign-in is throttled", async () => {
    mocks.signInEmail.mockResolvedValueOnce({
      error: { status: 429, message: "Too many requests." },
    });
    render(createElement(AuthForm));

    fireEvent.click(toggle("Create account"));
    fill("person@example.com", "password123");
    fireEvent.click(submitButton());

    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toBe(
        "Too many attempts. Try again in a moment.",
      );
    });
    expect(mocks.push).not.toHaveBeenCalled();
  });

  it("reports a failed account creation", async () => {
    mocks.signUpEmail.mockRejectedValueOnce(new Error("offline"));
    render(createElement(AuthForm));

    fireEvent.click(toggle("Create account"));
    fill("person@example.com", "password123");
    fireEvent.click(submitButton());

    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toBe(
        "Account could not be created. Try again.",
      );
    });
  });
});

describe("AuthForm pending state", () => {
  it("locks the form until the request settles", async () => {
    let finish: (value: unknown) => void = () => {};
    mocks.signInEmail.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    render(createElement(AuthForm));

    fill("person@example.com", "password123");
    fireEvent.click(submitButton());

    await waitFor(() => {
      expect(submitButton().textContent).toBe("Signing in…");
    });
    expect(submitButton().getAttribute("aria-busy")).toBe("true");
    expect((screen.getByLabelText("Email") as HTMLInputElement).disabled).toBe(true);

    fireEvent.click(toggle("Create account"));
    expect(toggle("Create account").getAttribute("aria-pressed")).toBe("false");

    fireEvent.click(submitButton());
    fireEvent.submit(document.querySelector("form")!);
    expect(mocks.signInEmail).toHaveBeenCalledTimes(1);

    finish({});
    await waitFor(() => {
      expect(mocks.push).toHaveBeenCalledWith("/forecast");
    });
  });

  it("labels account creation while it is pending", async () => {
    mocks.signUpEmail.mockReturnValue(new Promise(() => {}));
    render(createElement(AuthForm));

    fireEvent.click(toggle("Create account"));
    fill("person@example.com", "password123");
    fireEvent.click(submitButton());

    await waitFor(() => {
      expect(submitButton().textContent).toBe("Creating account…");
    });
  });
});

describe("AuthForm with email delivery", () => {
  it("leaves the new account locked until the inbox is verified", async () => {
    render(createElement(AuthForm, { mailEnabled: true }));

    fireEvent.click(toggle("Create account"));
    expect(screen.getByText(/We will email a link/)).toBeTruthy();

    fill("person@example.com", "password123");
    fireEvent.click(submitButton());

    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toContain(
        "Check your inbox",
      );
    });

    expect(mocks.signUpEmail).toHaveBeenCalledWith({
      email: "person@example.com",
      password: "password123",
      name: "Person",
      callbackURL: "/verify-email?next=%2Fforecast",
    });
    expect(mocks.signInEmail).not.toHaveBeenCalled();
    expect(mocks.push).not.toHaveBeenCalled();
    expect(
      (screen.getByLabelText("Password") as HTMLInputElement).value,
    ).toBe("");
  });

  it("offers the reset and verification links on sign in", () => {
    render(createElement(AuthForm, { mailEnabled: true }));

    expect(
      screen
        .getByRole("link", { name: "Forgot your password?" })
        .getAttribute("href"),
    ).toBe("/forgot-password?next=%2Fforecast");
    expect(
      screen
        .getByRole("link", { name: "send a new link" })
        .getAttribute("href"),
    ).toBe("/verify-email?next=%2Fforecast");
  });

  it("keeps the reset links hidden when mail is off", () => {
    render(createElement(AuthForm));

    expect(
      screen.queryByRole("link", { name: "Forgot your password?" }),
    ).toBeNull();
    expect(screen.queryByRole("link", { name: "send a new link" })).toBeNull();
  });
});
