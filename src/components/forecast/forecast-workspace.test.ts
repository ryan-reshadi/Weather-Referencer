// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import type { TemperatureUnit } from "@/lib/forecast/format";
import type { DailyForecast, Forecast } from "@/lib/weather/types";
import type {
  DayRecommendation,
  Outfit,
  RecommendationResult,
} from "@/lib/recommendation/types";
import { ForecastWorkspace } from "./forecast-workspace";

function day(overrides: Partial<DailyForecast> & { date: string }): DailyForecast {
  return {
    weatherCode: 0,
    condition: "Clear",
    icon: "sun",
    tempMaxC: 4,
    tempMinC: -1,
    feelsLikeMaxC: 2,
    feelsLikeMinC: -3,
    humidityMean: 55,
    rainChance: 10,
    precipitationMm: 0,
    windMaxKmh: 12,
    windGustKmh: 20,
    uvMax: 1,
    timezone: "Europe/London",
    ...overrides,
  };
}

const days: DailyForecast[] = [
  day({ date: "2026-12-07" }),
  day({
    date: "2026-12-08",
    condition: "Partly cloudy",
    icon: "partly-cloudy",
    humidityMean: 82,
    uvMax: 8,
  }),
  day({ date: "2026-12-09", condition: "Rain", icon: "rain" }),
  day({ date: "2026-12-10", condition: "Drizzle", icon: "drizzle" }),
  day({ date: "2026-12-11", condition: "Snow", icon: "snow" }),
  day({ date: "2026-12-12", condition: "Sleet", icon: "sleet" }),
  day({ date: "2026-12-13", condition: "Thunder", icon: "thunder" }),
  day({ date: "2026-12-14", condition: "Cloudy", icon: "cloud" }),
];

const forecast: Forecast = { timezone: "Europe/London", days };

const bestOutfit: Outfit = {
  id: "outfit-1",
  label: "Best match",
  items: [
    {
      id: "item-1",
      name: "Wool sweater",
      type: "sweater",
      category: "top",
      cues: ["warm", "layerable"],
    },
  ],
  reasons: ["Cuts the wind.", "Layers matched to a feels-like {feels} day."],
  warnings: [],
  missing: ["bottom"],
  warmth: 5,
  score: 90,
  feelsC: 8,
};

const lighterOutfit: Outfit = {
  id: "outfit-2",
  label: "Lighter option",
  items: [
    {
      id: "item-2",
      name: "Linen shirt",
      type: "shirt",
      category: "top",
      cues: [],
    },
    {
      id: "item-3",
      name: "Blue jeans",
      type: "jeans",
      category: "bottom",
      cues: [],
    },
  ],
  reasons: [],
  warnings: [
    "Rain is likely, but no rain-ready outer layer is in this outfit.",
  ],
  missing: [],
  warmth: 2,
  score: 60,
  feelsC: 8,
};

const recommendations: RecommendationResult = {
  wardrobeCount: 1,
  days: days.map((forecastDay, index): DayRecommendation => ({
    day: forecastDay,
    summary:
      index === 0 ? "Cold and clear: wear your warmest layers." : `Summary ${index}`,
    warnings: index === 0 ? ["Wind is strong today."] : [],
    outfits: index === 0 ? [bestOutfit, lighterOutfit] : [],
  })),
};

function renderWorkspace({
  result = recommendations,
  wardrobeCount = 1,
  initialUnit = "c",
}: {
  result?: RecommendationResult;
  wardrobeCount?: number;
  initialUnit?: TemperatureUnit;
} = {}) {
  return render(
    createElement(ForecastWorkspace, {
      forecast,
      recommendations: result,
      locationLabel: "London, England, GB",
      wardrobeCount,
      initialUnit,
    }),
  );
}

afterEach(cleanup);

describe("ForecastWorkspace header", () => {
  it("shows the place, the date range and the first day", () => {
    renderWorkspace();

    expect(screen.getByText("London, England, GB")).toBeTruthy();
    expect(
      screen.getByText("Monday, December 7 – Monday, December 14"),
    ).toBeTruthy();
    expect(
      screen.getByText("Cold and clear: wear your warmest layers."),
    ).toBeTruthy();
  });

  it("labels the day strip and marks today as pressed", () => {
    renderWorkspace();

    const today = screen.getByLabelText(
      "Today Dec 7: Clear, high 4 degrees, low -1 degrees",
    );
    expect(today.getAttribute("aria-pressed")).toBe("true");

    const tuesday = screen.getByLabelText(/^Tue Dec 8/);
    expect(tuesday.getAttribute("aria-pressed")).toBe("false");
  });

  it("reports the humidity in plain words for each day", () => {
    renderWorkspace();

    expect(screen.getByText("Humidity should stay comfortable.")).toBeTruthy();

    fireEvent.click(screen.getByLabelText(/^Tue Dec 8/));

    expect(screen.getByText("Humidity will make the air feel heavier.")).toBeTruthy();
    expect(screen.getByText("Summary 1")).toBeTruthy();
  });

  it("switches every temperature to Fahrenheit", () => {
    renderWorkspace();

    expect(screen.getByText("Feels like 2° · Low -1°")).toBeTruthy();

    fireEvent.click(screen.getByText("°F"));

    expect(screen.getByText("Feels like 36° · Low 30°")).toBeTruthy();
    expect(screen.getByText("Fahrenheit")).toBeTruthy();
    expect(screen.getByText("°F").getAttribute("aria-pressed")).toBe("true");
  });

  it("opens with the saved Fahrenheit default", () => {
    renderWorkspace({ initialUnit: "f" });

    expect(screen.getByText("Fahrenheit")).toBeTruthy();
    expect(screen.getByText("Feels like 36° · Low 30°")).toBeTruthy();
    expect(screen.getByText("°F").getAttribute("aria-pressed")).toBe("true");
  });
});

describe("ForecastWorkspace wardrobe note", () => {
  it("describes how many pieces were considered", () => {
    renderWorkspace({ wardrobeCount: 3 });

    expect(screen.getByText("3 pieces considered from your wardrobe.")).toBeTruthy();
    expect(screen.getByText("Edit wardrobe")).toBeTruthy();
  });

  it("explains an empty wardrobe and points at adding clothes", () => {
    renderWorkspace({ wardrobeCount: 0 });

    expect(
      screen.getByText(
        "Your wardrobe is empty, so there is nothing to build an outfit from yet.",
      ),
    ).toBeTruthy();
    expect(screen.getByText("Add clothes")).toBeTruthy();
  });
});

describe("ForecastWorkspace outfits", () => {
  it("ranks outfits with their pieces, cues, reasons and gaps", () => {
    renderWorkspace();

    expect(screen.getByText("Outfits from your closet")).toBeTruthy();
    expect(screen.getByText("Best match")).toBeTruthy();
    expect(screen.getByText("Lighter option")).toBeTruthy();
    expect(screen.getByText("1 piece")).toBeTruthy();
    expect(screen.getByText("2 pieces")).toBeTruthy();
    expect(screen.getByText("warm")).toBeTruthy();
    expect(screen.getByText("Why this works")).toBeTruthy();
    expect(screen.getByText("Cuts the wind.")).toBeTruthy();
    expect(screen.getByText("Missing from this outfit: bottom.")).toBeTruthy();
  });

  it("prints the reason temperature in the selected unit", () => {
    renderWorkspace();

    expect(
      screen.getByText("Layers matched to a feels-like 8° day."),
    ).toBeTruthy();

    fireEvent.click(screen.getByText("°F"));

    expect(
      screen.getByText("Layers matched to a feels-like 46° day."),
    ).toBeTruthy();
  });

  it("shows the warnings for the selected day", () => {
    renderWorkspace();

    expect(screen.getByRole("status").textContent).toContain(
      "Wind is strong today.",
    );
  });

  it("shows a warning that only one option carries", () => {
    renderWorkspace();

    expect(screen.getByText("Before you go")).toBeTruthy();
    expect(
      screen.getByText(
        "Rain is likely, but no rain-ready outer layer is in this outfit.",
      ),
    ).toBeTruthy();

    // The day banner repeats only what every option shares.
    expect(screen.getByRole("status").textContent).not.toContain(
      "Rain is likely",
    );
  });

  it("invites a complete outfit when the day has none", () => {
    renderWorkspace();

    fireEvent.click(screen.getByLabelText(/^Tue Dec 8/));

    expect(screen.getByText("A little more to work with")).toBeTruthy();
    expect(
      screen.getByText("Add a top and a bottom — or a dress or jumpsuit."),
    ).toBeTruthy();
    expect(screen.getByText("Build your wardrobe")).toBeTruthy();
    expect(screen.queryByRole("status")).toBeNull();
  });
});
