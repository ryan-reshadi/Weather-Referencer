import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireSession: vi.fn(),
  getSavedLocations: vi.fn(),
  header: vi.fn<
    (props: {
      user: { id: string; email: string };
      savedLocations: unknown[];
    }) => string
  >(() => "header"),
}));

vi.mock("@/lib/session", () => ({ requireSession: mocks.requireSession }));
vi.mock("@/lib/data/saved-locations", () => ({
  getSavedLocations: mocks.getSavedLocations,
}));
vi.mock("@/components/app-header", () => ({ AppHeader: mocks.header }));

import AppLayout from "./layout";

const USER = { id: "user-1", email: "person@example.com" };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireSession.mockResolvedValue({ user: USER });
  mocks.getSavedLocations.mockResolvedValue([]);
});

describe("AppLayout", () => {
  it("renders the authenticated header and page content", async () => {
    const layout = await AppLayout({
      children: createElement("p", null, "Page content"),
    });
    const html = renderToStaticMarkup(layout);

    expect(html).toContain("header");
    expect(html).toContain("Page content");
    expect(html).toContain("Weather data by Open-Meteo");
    expect(mocks.getSavedLocations).toHaveBeenCalledWith("user-1");
    expect(mocks.header.mock.calls[0]?.[0]).toEqual({
      user: USER,
      savedLocations: [],
    });
  });

  it("gives the header the account's saved places", async () => {
    const savedLocations = [
      {
        id: "place-1",
        label: "Brooklyn, New York, US",
        latitude: 40.6501,
        longitude: -73.9496,
      },
    ];
    mocks.getSavedLocations.mockResolvedValue(savedLocations);

    renderToStaticMarkup(
      await AppLayout({ children: createElement("p", null, "Page content") }),
    );

    expect(mocks.header.mock.calls[0]?.[0]).toEqual({
      user: USER,
      savedLocations,
    });
  });

  it("does not render the layout when the session gate redirects", async () => {
    mocks.requireSession.mockRejectedValueOnce(new Error("NEXT_REDIRECT"));

    await expect(
      AppLayout({ children: createElement("p", null, "Page content") }),
    ).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.header).not.toHaveBeenCalled();
    expect(mocks.getSavedLocations).not.toHaveBeenCalled();
  });
});
