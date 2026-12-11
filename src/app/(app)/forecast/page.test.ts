import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ClothingItem } from "@/lib/clothing";
import type { Forecast } from "@/lib/weather/types";
import { WeatherError } from "@/lib/weather/errors";

const mocks = vi.hoisted(() => ({
  requireSession: vi.fn(),
  getWardrobe: vi.fn(),
  getSavedLocations: vi.fn(),
  getForecast: vi.fn(),
  recommendOutfits: vi.fn(),
  workspace: vi.fn<(props: Record<string, unknown>) => string>(() => "workspace"),
  locationSearch: vi.fn<(props: Record<string, unknown>) => string>(() => "search"),
  saveButton: vi.fn<(props: Record<string, unknown>) => string>(() => "save"),
  unitValue: undefined as string | undefined,
}));

vi.mock("@/lib/session", () => ({ requireSession: mocks.requireSession }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      name === "temperature-unit" && mocks.unitValue
        ? { value: mocks.unitValue }
        : undefined,
  }),
}));
vi.mock("@/lib/data/wardrobe", () => ({ getWardrobe: mocks.getWardrobe }));
vi.mock("@/lib/data/saved-locations", () => ({
  getSavedLocations: mocks.getSavedLocations,
}));
vi.mock("@/lib/weather/open-meteo", () => ({
  getForecast: mocks.getForecast,
}));
vi.mock("@/lib/recommendation/engine", () => ({
  recommendOutfits: mocks.recommendOutfits,
}));
vi.mock("@/components/forecast/forecast-workspace", () => ({
  ForecastWorkspace: mocks.workspace,
}));
vi.mock("@/components/location-search", () => ({
  LocationSearch: mocks.locationSearch,
}));
vi.mock("@/components/saved-locations/save-location-button", () => ({
  SaveLocationButton: mocks.saveButton,
}));

import ForecastPage from "./page";

const FORECAST: Forecast = {
  timezone: "America/New_York",
  days: [
    {
      date: "2026-12-06",
      weatherCode: 1,
      condition: "Mainly clear",
      icon: "partly-cloudy",
      tempMaxC: 12,
      tempMinC: 4,
      feelsLikeMaxC: 11,
      feelsLikeMinC: 2,
      humidityMean: 55,
      rainChance: 10,
      precipitationMm: 0,
      windMaxKmh: 12,
      windGustKmh: 20,
      uvMax: 2,
      timezone: "America/New_York",
    },
  ],
};

const ITEM: ClothingItem = {
  id: "item-1",
  name: "Cotton tee",
  type: "t-shirt",
  category: "top",
  color: null,
  formality: null,
  descriptors: [],
  description: "",
};

const UNUSABLE_TARGETS: Record<string, string>[] = [
  { lat: "abc", lon: "0" },
  { lat: "45.52", lon: "east" },
  { lat: "1e999", lon: "0" },
  { lat: "91", lon: "0" },
  { lat: "45.52" },
];

const RECOMMENDATIONS = {
  days: [
    {
      day: FORECAST.days[0],
      outfits: [],
      summary: "A light layer is enough.",
      warnings: [],
    },
  ],
  wardrobeCount: 1,
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireSession.mockResolvedValue({ user: { id: "user-1" } });
  mocks.getWardrobe.mockResolvedValue([]);
  mocks.getSavedLocations.mockResolvedValue([]);
  mocks.getForecast.mockResolvedValue(FORECAST);
  mocks.recommendOutfits.mockReturnValue(RECOMMENDATIONS);
  mocks.unitValue = undefined;
});

async function renderPage(params: Record<string, string | string[]> = {}) {
  const page = await ForecastPage({ searchParams: Promise.resolve(params) });
  return renderToStaticMarkup(page);
}

describe("ForecastPage", () => {
  it("shows the empty wardrobe state until a location is chosen", async () => {
    const html = await renderPage();

    expect(html).toContain("Where are you headed?");
    expect(html).toContain("Build your wardrobe");
    expect(html).toContain("0 pieces");
    expect(mocks.getForecast).not.toHaveBeenCalled();
    expect(mocks.workspace).not.toHaveBeenCalled();
    expect(mocks.requireSession).toHaveBeenCalled();
    expect(mocks.getWardrobe).toHaveBeenCalledWith("user-1");
    expect(mocks.getSavedLocations).not.toHaveBeenCalled();
  });

  it("requests the forecast before the wardrobe finishes loading", async () => {
    let resolveWardrobe: (value: ClothingItem[]) => void = () => {};
    mocks.getWardrobe.mockReturnValueOnce(
      new Promise<ClothingItem[]>((resolve) => {
        resolveWardrobe = resolve;
      }),
    );
    let resolveForecast: (value: Forecast) => void = () => {};
    mocks.getForecast.mockReturnValueOnce(
      new Promise<Forecast>((resolve) => {
        resolveForecast = resolve;
      }),
    );

    const page = ForecastPage({
      searchParams: Promise.resolve({
        lat: "40.6501",
        lon: "-73.94958",
        label: "Brooklyn, NY",
      }),
    });

    try {
      await vi.waitFor(() => {
        expect(mocks.getForecast).toHaveBeenCalledTimes(1);
      });
    } finally {
      // Settle both requests even on failure so nothing leaks into the next test.
      resolveWardrobe([]);
      resolveForecast(FORECAST);
    }

    await expect(page).resolves.toBeTruthy();
  });

  it.each(UNUSABLE_TARGETS)(
    "asks for a place when the coordinates are unusable",
    async (params) => {
      const html = await renderPage(params);

      expect(html).toContain("Where are you headed?");
      expect(mocks.getForecast).not.toHaveBeenCalled();
      expect(mocks.workspace).not.toHaveBeenCalled();
    },
  );

  it("reads nothing without a session", async () => {
    mocks.requireSession.mockRejectedValueOnce(new Error("NEXT_REDIRECT"));

    await expect(
      renderPage({ lat: "40.6501", lon: "-73.94958" }),
    ).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.getWardrobe).not.toHaveBeenCalled();
    expect(mocks.getForecast).not.toHaveBeenCalled();
  });

  it("shows a recoverable message when the forecast service fails", async () => {
    mocks.getForecast.mockRejectedValueOnce(
      new WeatherError("The weather service could not be reached."),
    );

    const html = await renderPage({
      lat: "40.6501",
      lon: "-73.94958",
      label: "Brooklyn, NY",
    });

    expect(html).toContain("We could not load that forecast.");
    expect(html).toContain("The weather service could not be reached.");
    expect(html).toContain("Start over");
    expect(mocks.workspace).not.toHaveBeenCalled();
  });

  it.each([
    "The weather service returned an error.",
    "The forecast service returned unexpected data.",
  ])("surfaces %s through the error state", async (message) => {
    mocks.getForecast.mockRejectedValueOnce(new WeatherError(message));

    const html = await renderPage({
      lat: "40.6501",
      lon: "-73.94958",
      label: "Brooklyn, NY",
    });

    expect(html).toContain("We could not load that forecast.");
    expect(html).toContain(message);
    expect(mocks.workspace).not.toHaveBeenCalled();
  });

  it("turns an unexpected failure into a recoverable message", async () => {
    mocks.getForecast.mockRejectedValueOnce(new TypeError("boom"));

    const html = await renderPage({
      lat: "40.6501",
      lon: "-73.94958",
      label: "Brooklyn, NY",
    });

    expect(html).toContain("We could not load that forecast.");
    expect(html).toContain("The forecast could not be loaded right now.");
    expect(mocks.workspace).not.toHaveBeenCalled();
  });

  it("passes the forecast, wardrobe count, and label to the workspace", async () => {
    mocks.getWardrobe.mockResolvedValue([ITEM]);

    const html = await renderPage({
      lat: "40.6501",
      lon: "-73.94958",
      label: "Brooklyn, NY",
    });

    expect(html).toContain("workspace");
    expect(mocks.recommendOutfits).toHaveBeenCalledWith(FORECAST.days, [ITEM]);
    expect(mocks.workspace.mock.calls[0]?.[0]).toMatchObject({
      forecast: FORECAST,
      recommendations: RECOMMENDATIONS,
      locationLabel: "Brooklyn, NY",
      wardrobeCount: 1,
      initialUnit: "c",
    });
    expect(mocks.getSavedLocations).toHaveBeenCalledWith("user-1");
  });

  it("offers to save the place while it is not saved yet", async () => {
    await renderPage({
      lat: "40.6501",
      lon: "-73.94958",
      label: "Brooklyn, NY",
    });

    expect(mocks.saveButton.mock.calls[0]?.[0]).toMatchObject({
      latitude: 40.6501,
      longitude: -73.94958,
      label: "Brooklyn, NY",
      alreadySaved: false,
    });
  });

  it("shows the place as saved once its coordinates are stored", async () => {
    mocks.getSavedLocations.mockResolvedValue([
      {
        id: "place-1",
        label: "Brooklyn, NY",
        latitude: 40.6501,
        longitude: -73.9496,
      },
    ]);

    await renderPage({
      lat: "40.6501",
      lon: "-73.94958",
      label: "Brooklyn, NY",
    });

    expect(mocks.saveButton.mock.calls[0]?.[0]).toMatchObject({
      alreadySaved: true,
    });
  });

  it("opens the forecast with the saved default unit", async () => {
    mocks.unitValue = "f";

    await renderPage({
      lat: "40.6501",
      lon: "-73.94958",
      label: "Brooklyn, NY",
    });

    expect(mocks.workspace.mock.calls[0]?.[0]).toMatchObject({
      initialUnit: "f",
    });
  });

  it("caps an overlong location label at 120 characters", async () => {
    const label = "A".repeat(140);

    await renderPage({ lat: "40.6501", lon: "-73.94958", label });

    expect(mocks.workspace.mock.calls[0]?.[0]).toMatchObject({
      locationLabel: "A".repeat(120),
    });
  });
});
