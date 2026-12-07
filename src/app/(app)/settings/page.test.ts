import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireSession: vi.fn(),
  getCookie: vi.fn(),
  getSavedLocations: vi.fn(),
  savedList: vi.fn<(props: { locations: unknown[] }) => string>(
    () => "saved-list",
  ),
}));

vi.mock("@/lib/session", () => ({ requireSession: mocks.requireSession }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: mocks.getCookie }),
}));
vi.mock("@/lib/actions/preferences", () => ({
  setTemperatureUnit: vi.fn(),
}));
vi.mock("@/lib/data/saved-locations", () => ({
  getSavedLocations: mocks.getSavedLocations,
}));
vi.mock("@/components/saved-locations/saved-locations-list", () => ({
  SavedLocationsList: mocks.savedList,
}));

import SettingsPage from "./page";

function checkedValue(html: string) {
  for (const value of ["c", "f"]) {
    const input = html.match(
      new RegExp(`<input[^>]*value="${value}"[^>]*>`),
    )?.[0];

    if (input?.includes("checked")) return value;
  }

  return null;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireSession.mockResolvedValue({ user: { id: "user-1" } });
  mocks.getCookie.mockReturnValue(undefined);
  mocks.getSavedLocations.mockResolvedValue([]);
});

describe("SettingsPage", () => {
  it("defaults to Celsius when no preference is saved", async () => {
    const html = renderToStaticMarkup(await SettingsPage());

    expect(checkedValue(html)).toBe("c");
    expect(html).toContain("Default temperature unit");
    expect(html).toContain("Save preference");
  });

  it("marks the saved Fahrenheit preference as checked", async () => {
    mocks.getCookie.mockReturnValue({ value: "f" });

    const html = renderToStaticMarkup(await SettingsPage());

    expect(mocks.getCookie).toHaveBeenCalledWith("temperature-unit");
    expect(checkedValue(html)).toBe("f");
  });

  it("ignores an unknown saved value", async () => {
    mocks.getCookie.mockReturnValue({ value: "kelvin" });

    expect(checkedValue(renderToStaticMarkup(await SettingsPage()))).toBe("c");
  });

  it("does not read preferences without a session", async () => {
    mocks.requireSession.mockRejectedValueOnce(new Error("NEXT_REDIRECT"));

    await expect(SettingsPage()).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.getCookie).not.toHaveBeenCalled();
    expect(mocks.getSavedLocations).not.toHaveBeenCalled();
  });

  it("invites the user to save a place when none are stored", async () => {
    const html = renderToStaticMarkup(await SettingsPage());

    expect(mocks.getSavedLocations).toHaveBeenCalledWith("user-1");
    expect(html).toContain(
      "No saved places yet — open a forecast and choose Save this place.",
    );
    expect(html).toContain("0 of 12");
    expect(html).not.toContain("saved-list");
  });

  it("lists the saved places with the limit reached so far", async () => {
    const locations = [
      {
        id: "place-1",
        label: "Brooklyn, New York, US",
        latitude: 40.6501,
        longitude: -73.9496,
      },
    ];
    mocks.getSavedLocations.mockResolvedValue(locations);

    const html = renderToStaticMarkup(await SettingsPage());

    expect(html).toContain("saved-list");
    expect(html).toContain("1 of 12");
    expect(html).toContain("Saved locations");
    expect(mocks.savedList.mock.calls[0]?.[0]).toEqual({ locations });
  });
});
