// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  pathname: vi.fn(() => "/forecast"),
  push: vi.fn(),
  refresh: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname: mocks.pathname,
  useRouter: () => ({ push: mocks.push, refresh: mocks.refresh }),
}));
vi.mock("@/lib/auth-client", () => ({ authClient: { signOut: mocks.signOut } }));

import { AppHeader } from "./app-header";

beforeEach(() => {
  mocks.pathname.mockReturnValue("/forecast");
  mocks.signOut.mockResolvedValue({});
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("AppHeader sign out", () => {
  it("signs out and returns to the home page", async () => {
    render(
      createElement(AppHeader, {
        user: { name: "Ada Lovelace", email: "ada@example.com" },
      }),
    );

    fireEvent.click(screen.getByLabelText("Sign out"));

    await waitFor(() => {
      expect(mocks.push).toHaveBeenCalledWith("/");
    });
    expect(mocks.signOut).toHaveBeenCalled();
    expect(mocks.refresh).toHaveBeenCalled();
  });

  it("disables the control while the request is in flight", async () => {
    let finish: (value: unknown) => void = () => {};
    mocks.signOut.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    render(
      createElement(AppHeader, {
        user: { name: "Ada Lovelace", email: "ada@example.com" },
      }),
    );
    const button = screen.getByLabelText("Sign out") as HTMLButtonElement;

    fireEvent.click(button);

    await waitFor(() => {
      expect(button.disabled).toBe(true);
    });

    finish({});
    await waitFor(() => {
      expect(mocks.push).toHaveBeenCalledWith("/");
    });
  });
});
