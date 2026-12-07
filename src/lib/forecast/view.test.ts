import { describe, expect, it } from "vitest";
import { readForecastTarget, wardrobeSummary } from "./view";

describe("readForecastTarget", () => {
  it("reads a coordinate pair and its label", () => {
    expect(
      readForecastTarget({
        lat: "45.52",
        lon: "-122.68",
        label: "Portland, Oregon, US",
      }),
    ).toEqual({
      coordinates: { latitude: 45.52, longitude: -122.68 },
      label: "Portland, Oregon, US",
    });
  });

  it("takes the first value when a parameter repeats", () => {
    expect(
      readForecastTarget({
        lat: ["45.52", "10"],
        lon: ["-122.68", "20"],
        label: ["Portland", "Salem"],
      }),
    ).toEqual({
      coordinates: { latitude: 45.52, longitude: -122.68 },
      label: "Portland",
    });
  });

  it("falls back to a neutral label when none is given", () => {
    expect(readForecastTarget({ lat: "45.52", lon: "-122.68" })?.label).toBe(
      "Selected location",
    );
    expect(
      readForecastTarget({ lat: "45.52", lon: "-122.68", label: "   " })?.label,
    ).toBe("Selected location");
  });

  it("trims and caps a long label", () => {
    const label = readForecastTarget({
      lat: "45.52",
      lon: "-122.68",
      label: `  ${"x".repeat(200)}  `,
    })?.label;

    expect(label).toHaveLength(120);
  });

  it("asks for a place when the coordinates are missing or out of range", () => {
    expect(readForecastTarget({})).toBeNull();
    expect(readForecastTarget({ lat: "45.52" })).toBeNull();
    expect(readForecastTarget({ lat: "91", lon: "0" })).toBeNull();
    expect(readForecastTarget({ lat: "45.52", lon: "-181" })).toBeNull();
    expect(readForecastTarget({ lat: "", lon: "" })).toBeNull();
    expect(readForecastTarget({ lat: "north", lon: "0" })).toBeNull();
    expect(readForecastTarget({ lat: "45.52", lon: "east" })).toBeNull();
    expect(readForecastTarget({ lat: "Infinity", lon: "0" })).toBeNull();
    expect(readForecastTarget({ lat: "1e999", lon: "0" })).toBeNull();
  });
});

describe("wardrobeSummary", () => {
  it("invites an empty wardrobe to add pieces", () => {
    expect(wardrobeSummary(0)).toEqual({
      countLabel: "0 pieces",
      hint: "Add a few pieces now, or choose a location and see the weather first.",
      actionLabel: "Build your wardrobe",
    });
  });

  it("uses the singular for a single piece", () => {
    expect(wardrobeSummary(1)).toEqual({
      countLabel: "1 piece",
      hint: "Your pieces are ready. A location is all the forecast needs.",
      actionLabel: "Open wardrobe",
    });
  });

  it("counts several pieces", () => {
    expect(wardrobeSummary(4)).toEqual({
      countLabel: "4 pieces",
      hint: "Your pieces are ready. A location is all the forecast needs.",
      actionLabel: "Open wardrobe",
    });
  });
});
