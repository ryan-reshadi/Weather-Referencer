import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  pathname: vi.fn(() => "/forecast"),
  push: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname: mocks.pathname,
  useRouter: () => ({ push: mocks.push, refresh: mocks.refresh }),
}));
vi.mock("@/lib/auth-client", () => ({
  authClient: { signOut: vi.fn() },
}));

import type { SavedLocation } from "@/lib/saved-locations";
import { AppHeader } from "./app-header";

function renderHeader(
  user: { name?: string | null; email: string },
  savedLocations: SavedLocation[] = [],
) {
  return renderToStaticMarkup(
    createElement(AppHeader, { user, savedLocations }),
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.pathname.mockReturnValue("/forecast");
});

describe("AppHeader", () => {
  it("uses the wordmark as the forecast link", () => {
    const html = renderHeader({
      name: "Ada Lovelace",
      email: "person@example.com",
    });

    expect(html).toContain('href="/forecast"');
    expect(html).toContain('aria-label="Weather Referencer forecast"');
    expect(html).toContain("Weather");
    expect(html).toContain("Referencer");
    expect(html).not.toContain('aria-label="Main navigation"');
    expect(html).not.toContain(">Forecast<");
    expect(html).not.toContain(">Wardrobe<");
  });

  it("shows the account trigger on the right", () => {
    const html = renderHeader({
      name: "Ada Lovelace",
      email: "person@example.com",
    });

    expect(html).toContain("AL");
    expect(html).toContain("Ada Lovelace");
    expect(html).toContain('aria-label="Account menu for Ada Lovelace"');
    expect(html).toContain('aria-haspopup="menu"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain('aria-label="Sign out"');
  });

  it("hands the saved places to the account menu", () => {
    const html = renderHeader(
      { name: "Ada Lovelace", email: "person@example.com" },
      [
        {
          id: "place-1",
          label: "Brooklyn, New York, US",
          latitude: 40.6501,
          longitude: -73.9496,
        },
      ],
    );

    // The menu is closed on first render, so the list only shows on open.
    expect(html).toContain('aria-haspopup="menu"');
    expect(html).not.toContain("Brooklyn, New York, US");
  });

  it("falls back to the email when no name is available", () => {
    const html = renderHeader({ name: "   ", email: "person@example.com" });

    expect(html).toContain(">P<");
    expect(html).toContain("person@example.com");
    expect(html).toContain('aria-label="Account menu for person@example.com"');
  });
});
