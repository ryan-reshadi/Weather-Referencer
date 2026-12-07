// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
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
vi.mock("@/lib/auth-client", () => ({
  authClient: { signOut: mocks.signOut },
}));

import { AppHeader } from "./app-header";

const USER = { name: "Ada Lovelace", email: "ada@example.com" };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.pathname.mockReturnValue("/forecast");
  mocks.signOut.mockResolvedValue({});
});

afterEach(cleanup);

describe("AppHeader account menu", () => {
  it("closes the menu when the route changes", () => {
    const { rerender } = render(
      createElement(AppHeader, { user: USER, savedLocations: [] }),
    );

    fireEvent.click(
      screen.getByRole("button", {
        name: "Account menu for Ada Lovelace",
      }),
    );
    expect(screen.getByRole("menu")).toBeTruthy();

    mocks.pathname.mockReturnValue("/settings");
    rerender(createElement(AppHeader, { user: USER, savedLocations: [] }));

    expect(screen.queryByRole("menu")).toBeNull();
  });
});
