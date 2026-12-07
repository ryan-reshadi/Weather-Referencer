import { describe, expect, it } from "vitest";
import type { ClothingItem, ClothingType } from "@/lib/clothing";
import type { DailyForecast } from "@/lib/weather/types";
import { profileItem } from "./attributes";
import { recommendOutfits } from "./engine";

function item(
  id: string,
  name: string,
  type: ClothingType,
  category: ClothingItem["category"],
  descriptors: string[] = [],
  description = "",
): ClothingItem {
  return { id, name, type, category, descriptors, description };
}

function day(overrides: Partial<DailyForecast> = {}): DailyForecast {
  return {
    date: "2026-12-06",
    weatherCode: 1,
    condition: "Mainly clear",
    icon: "partly-cloudy",
    tempMaxC: 20,
    tempMinC: 12,
    feelsLikeMaxC: 20,
    feelsLikeMinC: 12,
    humidityMean: 55,
    rainChance: 5,
    precipitationMm: 0,
    windMaxKmh: 10,
    windGustKmh: 18,
    uvMax: 3,
    timezone: "America/New_York",
    ...overrides,
  };
}

const hotDry = day({
  weatherCode: 0,
  condition: "Clear sky",
  icon: "sun",
  tempMaxC: 31,
  tempMinC: 21,
  feelsLikeMaxC: 33,
  feelsLikeMinC: 23,
  humidityMean: 40,
  rainChance: 0,
  windMaxKmh: 8,
  windGustKmh: 14,
  uvMax: 8,
});

const coldRain = day({
  weatherCode: 63,
  condition: "Rain",
  icon: "rain",
  tempMaxC: 7,
  tempMinC: 2,
  feelsLikeMaxC: 4,
  feelsLikeMinC: -1,
  humidityMean: 84,
  rainChance: 82,
  precipitationMm: 8,
  windMaxKmh: 34,
  windGustKmh: 52,
  uvMax: 1,
});

const hotHumid = day({
  weatherCode: 2,
  condition: "Partly cloudy",
  icon: "partly-cloudy",
  tempMaxC: 29,
  tempMinC: 23,
  feelsLikeMaxC: 32,
  feelsLikeMinC: 26,
  humidityMean: 82,
  rainChance: 20,
  uvMax: 6,
});

const wardrobe: ClothingItem[] = [
  item("tee", "Cotton tee", "t-shirt", "top", ["thin", "breathable"], "Light cotton"),
  item("linen", "Linen shirt", "shirt", "top", ["breathable"], "Airy linen"),
  item("sweater", "Wool sweater", "sweater", "top", ["thick", "wool"], "Chunky knit"),
  item("hoodie", "Fleece hoodie", "hoodie", "top", ["thick", "fleece"], "Warm fleece"),
  item("shorts", "Everyday shorts", "shorts", "bottom", ["thin"]),
  item("jeans", "Blue jeans", "jeans", "bottom", []),
  item("shell", "Rain shell", "rain-shell", "outerwear", ["waterproof", "windproof"]),
  item("coat", "Winter coat", "coat", "outerwear", ["insulated", "thick"]),
  item("boots", "Rain boots", "boots", "footwear", ["waterproof"]),
  item("sneakers", "Canvas sneakers", "sneakers", "footwear", ["lightweight"]),
  item("dress", "Summer dress", "dress", "full_body", ["thin", "breathable"]),
  item("umbrella", "Packable umbrella", "umbrella", "accessory", ["waterproof"]),
];

describe("recommendOutfits", () => {
  it("keeps a hot dry day light and leaves the coat out", () => {
    const result = recommendOutfits([hotDry], wardrobe);
    const best = result.days[0].outfits[0];

    expect(best).toBeDefined();
    expect(best.items.length).toBeGreaterThan(0);
    expect(best.items.some((entry) => entry.type === "coat")).toBe(false);
    expect(best.items.some((entry) => entry.type === "boots")).toBe(false);
  });

  it("selects warm, rain-ready layers for a cold rainy day", () => {
    const result = recommendOutfits([coldRain], wardrobe);
    const best = result.days[0].outfits[0];

    expect(best.items.some((entry) => entry.name === "Rain shell")).toBe(true);
    expect(best.items.some((entry) => entry.name === "Wool sweater")).toBe(true);
    expect(best.items.some((entry) => entry.name === "Rain boots")).toBe(true);
    expect(best.warnings.join(" ")).not.toContain("no rain-ready");
  });

  it("uses description keywords for selection", () => {
    const descriptionShell = item(
      "description-shell",
      "Mystery layer",
      "jacket",
      "outerwear",
      [],
      "A packable waterproof shell for wet days.",
    );

    expect(profileItem(descriptionShell).rain).toBeGreaterThanOrEqual(2);

    const result = recommendOutfits([coldRain], [
      item("tee", "Cotton tee", "t-shirt", "top"),
      item("jeans", "Blue jeans", "jeans", "bottom"),
      item("sneakers", "Canvas sneakers", "sneakers", "footwear"),
      descriptionShell,
    ]);

    expect(
      result.days[0].outfits[0].items.some(
        (entry) => entry.name === "Mystery layer",
      ),
    ).toBe(true);
  });

  it("warns instead of inventing rain gear", () => {
    const result = recommendOutfits([coldRain], [
      item("tee", "Cotton tee", "t-shirt", "top"),
      item("jeans", "Blue jeans", "jeans", "bottom"),
      item("sneakers", "Canvas sneakers", "sneakers", "footwear"),
    ]);

    expect(result.days[0].warnings.join(" ")).toContain("no rain-ready");
    expect(result.days[0].outfits[0].items).toHaveLength(3);
  });

  it("prefers breathable fabric in warm humidity", () => {
    const result = recommendOutfits([hotHumid], [
      item("linen", "Linen shirt", "shirt", "top", ["breathable"], "Airy linen"),
      item("hoodie", "Fleece hoodie", "hoodie", "top", ["thick", "fleece"], "Warm fleece"),
      item("shorts", "Everyday shorts", "shorts", "bottom", ["thin"]),
      item("sneakers", "Canvas sneakers", "sneakers", "footwear", ["lightweight"]),
    ]);
    const best = result.days[0].outfits[0];

    expect(best.items.some((entry) => entry.name === "Linen shirt")).toBe(true);
    expect(best.items.some((entry) => entry.name === "Fleece hoodie")).toBe(false);
  });

  it("supports a full-body outfit without requiring a bottom", () => {
    const result = recommendOutfits([hotDry], [
      item("dress", "Summer dress", "dress", "full_body", ["thin"]),
      item("sandals", "Leather sandals", "sandals", "footwear"),
    ]);
    const best = result.days[0].outfits[0];

    expect(best.items.some((entry) => entry.type === "dress")).toBe(true);
    expect(best.missing).not.toContain("bottom");
  });

  it("does not suggest a summer dress in cold rain", () => {
    const result = recommendOutfits([coldRain], [
      item("sweater", "Wool sweater", "sweater", "top", ["thick", "wool"]),
      item("jeans", "Blue jeans", "jeans", "bottom"),
      item("shell", "Rain shell", "rain-shell", "outerwear", ["waterproof"]),
      item("boots", "Rain boots", "boots", "footwear", ["waterproof"]),
      item("dress", "Summer dress", "dress", "full_body", ["thin"]),
    ]);

    expect(
      result.days[0].outfits.every((outfit) =>
        outfit.items.every((entry) => entry.name !== "Summer dress"),
      ),
    ).toBe(true);
  });

  it("returns no outfits and a clear warning for an empty wardrobe", () => {
    const result = recommendOutfits([hotDry], []);

    expect(result.days[0].outfits).toHaveLength(0);
    expect(result.days[0].warnings.join(" ")).toContain("Add clothes");
  });

  it("treats the lightweight preset as a lighter layer", () => {
    const regular = item("shirt", "Everyday shirt", "shirt", "top");
    const lightweight = item(
      "light-shirt",
      "Light shirt",
      "shirt",
      "top",
      ["lightweight"],
    );

    expect(profileItem(lightweight).warmth).toBeLessThan(
      profileItem(regular).warmth,
    );
    expect(profileItem(lightweight).cues).toContain("lightweight");
  });

  it("only promotes warnings shared by every outfit", () => {
    const result = recommendOutfits([hotDry], [
      item("tee", "Cotton tee", "t-shirt", "top"),
      item("shorts", "Everyday shorts", "shorts", "bottom"),
      item("dress", "Summer dress", "dress", "full_body", ["thin"]),
      item("sandals", "Leather sandals", "sandals", "footwear"),
    ]);

    expect(result.days[0].outfits.length).toBeGreaterThan(1);
    expect(result.days[0].warnings.join(" ")).not.toContain("Add a top");
    expect(result.days[0].warnings.join(" ")).not.toContain("Add a bottom");
  });

  it("shows a rain warning when no outfit has a rain-ready outer layer", () => {
    const result = recommendOutfits([coldRain], [
      item("tee", "Cotton tee", "t-shirt", "top"),
      item("jeans", "Blue jeans", "jeans", "bottom"),
      item("sneakers", "Canvas sneakers", "sneakers", "footwear"),
    ]);

    expect(result.days[0].warnings.join(" ")).toContain("no rain-ready");
  });

  it("caps each day at three distinct outfits", () => {
    const result = recommendOutfits([coldRain], wardrobe);
    const outfits = result.days[0].outfits;

    expect(outfits.length).toBeLessThanOrEqual(3);
    expect(new Set(outfits.map((outfit) => outfit.id)).size).toBe(
      outfits.length,
    );
  });
});
