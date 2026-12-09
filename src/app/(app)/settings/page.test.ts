import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireSession: vi.fn(),
  getCookie: vi.fn(),
  getSavedLocations: vi.fn(),
  getLinkedProviderIds: vi.fn(),
  googleConfigured: { value: false },
  savedList: vi.fn<(props: { locations: unknown[] }) => string>(
    () => "saved-list",
  ),
  connectGoogle: vi.fn<(props: { linked: boolean }) => string>(
    () => "connect-google",
  ),
}));

vi.mock("@/lib/session", () => ({ requireSession: mocks.requireSession }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: mocks.getCookie }),
  headers: async () => new Headers(),
}));
vi.mock("@/lib/auth", () => ({
  get googleConfigured() {
    return mocks.googleConfigured.value;
  },
}));
vi.mock("@/lib/data/accounts", () => ({
  getLinkedProviderIds: mocks.getLinkedProviderIds,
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
vi.mock("@/components/settings/connect-google-button", () => ({
  ConnectGoogleButton: mocks.connectGoogle,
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
  mocks.getLinkedProviderIds.mockResolvedValue([]);
  mocks.googleConfigured.value = false;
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

  it("offers no Google section when the provider is not configured", async () => {
    const html = renderToStaticMarkup(await SettingsPage());

    expect(html).not.toContain("connect-google");
    expect(html).not.toContain("Google sign-in");
    expect(mocks.getLinkedProviderIds).not.toHaveBeenCalled();
  });

  it("offers to connect Google when the account has no Google link", async () => {
    mocks.googleConfigured.value = true;
    mocks.getLinkedProviderIds.mockResolvedValue(["credential"]);

    const html = renderToStaticMarkup(await SettingsPage());

    expect(html).toContain("Google sign-in");
    expect(html).toContain("connect-google");
    expect(mocks.connectGoogle.mock.calls[0]?.[0]).toEqual({ linked: false });
  });

  it("shows Google as connected when the account already has the link", async () => {
    mocks.googleConfigured.value = true;
    mocks.getLinkedProviderIds.mockResolvedValue(["credential", "google"]);

    const html = renderToStaticMarkup(await SettingsPage());

    expect(html).toContain("connect-google");
    expect(mocks.connectGoogle.mock.calls[0]?.[0]).toEqual({ linked: true });
  });

  it("offers the link when no provider is reported", async () => {
    mocks.googleConfigured.value = true;
    mocks.getLinkedProviderIds.mockResolvedValueOnce([]);

    const html = renderToStaticMarkup(await SettingsPage());

    expect(html).toContain("connect-google");
    expect(mocks.connectGoogle.mock.calls[0]?.[0]).toEqual({ linked: false });
  });
});
