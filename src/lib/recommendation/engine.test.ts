import { describe, expect, it } from "vitest";
import type { ClothingItem, ClothingType } from "@/lib/clothing";
import { styleFit } from "@/lib/style";
import type { DailyForecast } from "@/lib/weather/types";
import { profileItem } from "./attributes";
import {
  buildContext,
  buildWarnings,
  missingParts,
  recommendOutfits,
  sharedWarnings,
} from "./engine";
import { FEELS_TEMPERATURE_TOKEN, type Outfit } from "./types";

function item(
  id: string,
  name: string,
  type: ClothingType,
  category: ClothingItem["category"],
  descriptors: string[] = [],
  description = "",
  color: ClothingItem["color"] = null,
  formality: ClothingItem["formality"] = null,
): ClothingItem {
  return {
    id,
    name,
    type,
    category,
    descriptors,
    description,
    color,
    formality,
  };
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
describe("buildContext", () => {
  const feelsAt = (value: number) =>
    day({ feelsLikeMaxC: value, feelsLikeMinC: value });

  it("steps the warmth target down as it gets colder", () => {
    expect(buildContext(feelsAt(30)).targetWarmth).toBe(0.9);
    expect(buildContext(feelsAt(25)).targetWarmth).toBe(1.6);
    expect(buildContext(feelsAt(21)).targetWarmth).toBe(2.3);
    expect(buildContext(feelsAt(18)).targetWarmth).toBe(3.2);
    expect(buildContext(feelsAt(13)).targetWarmth).toBe(4.2);
    expect(buildContext(feelsAt(8)).targetWarmth).toBe(5.2);
    expect(buildContext(feelsAt(-3)).targetWarmth).toBe(7.2);
  });

  it("raises the rain risk from measured precipitation", () => {
    expect(
      buildContext(day({ rainChance: 0, precipitationMm: 0.1 })).rainRisk,
    ).toBe(0);
    expect(
      buildContext(day({ rainChance: 0, precipitationMm: 0.5 })).rainRisk,
    ).toBe(35);
    expect(
      buildContext(day({ rainChance: 0, precipitationMm: 3 })).rainRisk,
    ).toBe(65);
    expect(
      buildContext(day({ rainChance: 90, precipitationMm: 0 })).rainRisk,
    ).toBe(90);
  });

  it("flags snow, freezing air, and humidity separately", () => {
    const snowy = buildContext(
      day({ weatherCode: 73, feelsLikeMaxC: -2, feelsLikeMinC: -2 }),
    );

    expect(snowy.snow).toBe(true);
    expect(snowy.freezing).toBe(true);
    expect(snowy.cold).toBe(true);
    expect(snowy.humid).toBe(false);

    const muggy = buildContext(
      day({ feelsLikeMaxC: 22, feelsLikeMinC: 22, humidityMean: 82 }),
    );

    expect(muggy.humid).toBe(true);
    expect(muggy.snow).toBe(false);
    expect(muggy.freezing).toBe(false);
  });
});

describe("missingParts", () => {
  const top = profileItem(item("tee", "Cotton tee", "t-shirt", "top"));
  const bottom = profileItem(item("jeans", "Blue jeans", "jeans", "bottom"));
  const footwear = profileItem(
    item("sneakers", "Canvas sneakers", "sneakers", "footwear"),
  );
  const dress = profileItem(item("dress", "Summer dress", "dress", "full_body"));

  it("names every part an empty candidate lacks", () => {
    expect(missingParts({ accessories: [] })).toEqual([
      "top",
      "bottom",
      "footwear",
    ]);
  });

  it("lets a full-body item cover top and bottom", () => {
    expect(missingParts({ fullBody: dress, accessories: [] })).toEqual([
      "footwear",
    ]);
  });

  it("reports nothing for a complete outfit", () => {
    expect(missingParts({ top, bottom, footwear, accessories: [] })).toEqual(
      [],
    );
  });
});

describe("buildWarnings", () => {
  const tee = profileItem(item("tee", "Cotton tee", "t-shirt", "top"));
  const shell = profileItem(
    item("shell", "Rain shell", "rain-shell", "outerwear", [
      "waterproof",
      "windproof",
    ]),
  );
  const boots = profileItem(
    item("boots", "Rain boots", "boots", "footwear", ["waterproof"]),
  );

  it("asks for the parts a sparse candidate is missing", () => {
    expect(buildWarnings({ accessories: [] }, buildContext(day()))).toEqual([
      "Add footwear to complete this outfit.",
      "Add a top or full-body item to complete this outfit.",
      "Add a bottom to complete this outfit.",
    ]);
  });

  it("flags rain and wind when the outer layer cannot answer them", () => {
    expect(
      buildWarnings({ top: tee, accessories: [] }, buildContext(coldRain)),
    ).toEqual([
      "Rain is likely, but no rain-ready outer layer is in this outfit.",
      "It will be windy, but no wind-resistant outer layer is in this outfit.",
      "Add footwear to complete this outfit.",
      "Add a bottom to complete this outfit.",
    ]);
  });

  it("accepts an outer layer that handles both", () => {
    expect(
      buildWarnings(
        { top: tee, outer: shell, footwear: boots, accessories: [] },
        buildContext(coldRain),
      ),
    ).toEqual(["Add a bottom to complete this outfit."]);
  });
});
describe("recommendOutfits weather branches", () => {
  const snowy = day({
    weatherCode: 71,
    condition: "Snow",
    icon: "snow",
    tempMaxC: -1,
    tempMinC: -6,
    feelsLikeMaxC: -2,
    feelsLikeMinC: -8,
    humidityMean: 80,
    rainChance: 70,
    precipitationMm: 2,
    windMaxKmh: 20,
    windGustKmh: 30,
    uvMax: 1,
  });

  const freezing = day({
    weatherCode: 3,
    tempMaxC: -1,
    tempMinC: -1,
    feelsLikeMaxC: -1,
    feelsLikeMinC: -1,
    humidityMean: 60,
    rainChance: 0,
    precipitationMm: 0,
    windMaxKmh: 8,
    windGustKmh: 12,
  });

  const calmCold = day({
    weatherCode: 2,
    feelsLikeMaxC: 9,
    feelsLikeMinC: 9,
    humidityMean: 60,
    rainChance: 0,
    precipitationMm: 0,
    windMaxKmh: 8,
    windGustKmh: 10,
  });

  const muggyRain = day({
    weatherCode: 61,
    feelsLikeMaxC: 20,
    feelsLikeMinC: 20,
    humidityMean: 82,
    rainChance: 60,
    precipitationMm: 1,
    windMaxKmh: 12,
    windGustKmh: 20,
    uvMax: 3,
  });

  const rainyMild = day({
    weatherCode: 61,
    feelsLikeMaxC: 19,
    feelsLikeMinC: 19,
    humidityMean: 60,
    rainChance: 60,
    precipitationMm: 1,
    windMaxKmh: 10,
    windGustKmh: 15,
  });

  const settled = day({
    weatherCode: 1,
    feelsLikeMaxC: 13,
    feelsLikeMinC: 13,
    humidityMean: 55,
    rainChance: 5,
    precipitationMm: 0,
    windMaxKmh: 10,
    windGustKmh: 18,
    uvMax: 3,
  });

  const tee = item("tee", "Cotton tee", "t-shirt", "top");
  const sweater = item("sweater", "Wool sweater", "sweater", "top", [
    "thick",
    "wool",
  ]);
  const jeans = item("jeans", "Blue jeans", "jeans", "bottom");
  const shorts = item("shorts", "Everyday shorts", "shorts", "bottom", ["thin"]);
  const sneakers = item("sneakers", "Canvas sneakers", "sneakers", "footwear");
  const boots = item("boots", "Rain boots", "boots", "footwear", [
    "waterproof",
  ]);
  const shell = item("shell", "Rain shell", "rain-shell", "outerwear", [
    "waterproof",
    "windproof",
  ]);
  const coat = item("coat", "Winter coat", "coat", "outerwear", [
    "insulated",
    "thick",
  ]);

  it("keeps snow wear warm and water resistant", () => {
    const result = recommendOutfits([snowy], [sweater, jeans, boots, shell]);
    const best = result.days[0].outfits[0];

    expect(result.days[0].summary).toContain("snow");
    expect(best.reasons).toContain("Warm, water-resistant choices for snow.");
    expect(best.items.map((entry) => entry.name)).toContain("Rain boots");
  });

  it("prefers boots over sneakers when the air is freezing", () => {
    const result = recommendOutfits(
      [freezing],
      [sweater, jeans, sneakers, boots],
    );

    expect(result.days[0].summary).toBe("Freezing and settled.");
    expect(result.days[0].outfits[0].items.map((entry) => entry.name)).toContain(
      "Rain boots",
    );
  });

  it("summarises every feels-like band", () => {
    const summary = (value: number) =>
      recommendOutfits(
        [day({ feelsLikeMaxC: value, feelsLikeMinC: value })],
        wardrobe,
      ).days[0].summary;

    expect(summary(30)).toBe("Hot and settled.");
    expect(summary(25)).toBe("Warm and settled.");
    expect(summary(21)).toBe("Mild and settled.");
    expect(summary(13)).toBe("Cool and settled.");
    expect(summary(-3)).toBe("Freezing and settled.");
  });

  it("lists the day's headline conditions in order", () => {
    const result = recommendOutfits(
      [
        day({
          feelsLikeMaxC: 30,
          feelsLikeMinC: 30,
          humidityMean: 82,
          rainChance: 35,
          precipitationMm: 0,
          windMaxKmh: 34,
          windGustKmh: 50,
          uvMax: 8,
        }),
      ],
      wardrobe,
    );

    expect(result.days[0].summary).toBe(
      "Hot, with a chance of rain, humid, windy.",
    );
  });

  it("explains a settled day when nothing else stands out", () => {
    const result = recommendOutfits([settled], [sweater, jeans, sneakers]);

    expect(result.days[0].outfits[0].reasons).toEqual([
      `Layers matched to a feels-like ${FEELS_TEMPERATURE_TOKEN} day.`,
    ]);
    expect(result.days[0].outfits[0].feelsC).toBe(13);
  });

  it("adds an outer layer on a calm cold day", () => {
    const result = recommendOutfits([calmCold], [
      sweater,
      jeans,
      shell,
      coat,
      boots,
    ]);

    expect(
      result.days[0].outfits[0].items.some(
        (entry) => entry.category === "outerwear",
      ),
    ).toBe(true);
  });

  it("adds breathable layers and a shell on a humid rainy day", () => {
    const result = recommendOutfits([muggyRain], [
      item("linen", "Linen shirt", "shirt", "top", ["breathable"]),
      shorts,
      shell,
      sneakers,
    ]);
    const best = result.days[0].outfits[0];

    expect(best.items.map((entry) => entry.name)).toEqual(
      expect.arrayContaining(["Linen shirt", "Rain shell"]),
    );
    expect(best.reasons).toContain("Breathable layers for humid air.");
  });

  it("keeps a breathable dress for a humid day", () => {
    const result = recommendOutfits([hotHumid], [
      item("dress", "Summer dress", "dress", "full_body", [
        "thin",
        "breathable",
      ]),
      item("sandals", "Leather sandals", "sandals", "footwear"),
    ]);
    const best = result.days[0].outfits[0];

    expect(best.items.some((entry) => entry.type === "dress")).toBe(true);
    expect(best.reasons).toContain("Breathable layers for humid air.");
  });

  it("keeps a full-body item on a rainy day", () => {
    const result = recommendOutfits([rainyMild], [
      item("dress", "Summer dress", "dress", "full_body", ["thin"]),
      boots,
    ]);

    expect(
      result.days[0].outfits[0].items.some((entry) => entry.type === "dress"),
    ).toBe(true);
  });

  it("orders several full-body options", () => {
    const result = recommendOutfits([hotHumid], [
      item("dress", "Summer dress", "dress", "full_body", [
        "thin",
        "breathable",
      ]),
      item("jumpsuit", "Linen jumpsuit", "jumpsuit", "full_body", [
        "thin",
        "breathable",
      ]),
      item("sandals", "Leather sandals", "sandals", "footwear"),
    ]);

    expect(result.days[0].outfits).toHaveLength(2);
    expect(
      result.days[0].outfits.every((outfit) =>
        outfit.items.some(
          (entry) => entry.type === "dress" || entry.type === "jumpsuit",
        ),
      ),
    ).toBe(true);
  });

  it("drops a light full-body item on a cold day but keeps a warm one", () => {
    const result = recommendOutfits([coldRain], [
      sweater,
      jeans,
      shell,
      boots,
      item("dress", "Summer dress", "dress", "full_body", ["thin"]),
      item("jumpsuit", "Thermal jumpsuit", "jumpsuit", "full_body", [
        "thick",
        "insulated",
      ]),
    ]);
    const names = result.days[0].outfits.flatMap((outfit) =>
      outfit.items.map((entry) => entry.name),
    );

    expect(names).not.toContain("Summer dress");
    expect(names).toContain("Thermal jumpsuit");
  });

  it("picks at most two accessories", () => {
    const result = recommendOutfits([freezing], [
      sweater,
      jeans,
      boots,
      item("gloves", "Wool gloves", "gloves", "accessory"),
      item("hat", "Wool beanie", "hat", "accessory"),
      item("scarf", "Wool scarf", "scarf", "accessory"),
    ]);
    const accessories = result.days[0].outfits[0].items.filter(
      (entry) => entry.category === "accessory",
    );

    expect(accessories).toHaveLength(2);
  });

  it("does not repeat an accessory that serves two purposes", () => {
    const sunnyFreeze = day({
      weatherCode: 0,
      feelsLikeMaxC: -1,
      feelsLikeMinC: -1,
      humidityMean: 50,
      rainChance: 0,
      precipitationMm: 0,
      windMaxKmh: 8,
      windGustKmh: 10,
      uvMax: 8,
    });
    const result = recommendOutfits([sunnyFreeze], [
      sweater,
      jeans,
      boots,
      item("hat", "Wool beanie", "hat", "accessory"),
    ]);
    const accessories = result.days[0].outfits[0].items.filter(
      (entry) => entry.category === "accessory",
    );

    expect(accessories.map((entry) => entry.name)).toEqual(["Wool beanie"]);
  });

  it("falls back to any rain-ready accessory without an umbrella", () => {
    const result = recommendOutfits([coldRain], [
      sweater,
      jeans,
      boots,
      item("rain-cover", "Packable rain cover", "other", "accessory", [
        "waterproof",
      ]),
    ]);

    expect(result.days[0].outfits[0].items.map((entry) => entry.name)).toContain(
      "Packable rain cover",
    );
  });

  it("warns about missing footwear and lists it as missing", () => {
    const result = recommendOutfits([hotDry], [tee, shorts]);
    const best = result.days[0].outfits[0];

    expect(best.missing).toEqual(["footwear"]);
    expect(best.warnings).toContain("Add footwear to complete this outfit.");
  });

  it("asks for a top and bottom when the wardrobe has only accessories", () => {
    const result = recommendOutfits([hotDry], [
      item("umbrella", "Packable umbrella", "umbrella", "accessory", [
        "waterproof",
      ]),
    ]);

    expect(result.days[0].outfits).toHaveLength(0);
    expect(result.days[0].warnings).toEqual([
      "Add at least one top and one bottom, or a full-body item, to build an outfit.",
    ]);
  });

  it("labels lighter and warmer alternatives", () => {
    const result = recommendOutfits([settled], [
      item("plain-tee", "Cotton tee", "t-shirt", "top"),
      item("plain-sweater", "Wool sweater", "sweater", "top"),
      item("trousers", "Wool trousers", "pants", "bottom"),
      item("heavy-jeans", "Heavy jeans", "jeans", "bottom", ["thick"]),
      sneakers,
    ]);
    const labels = result.days[0].outfits.map((outfit) => outfit.label);

    expect(labels).toHaveLength(3);
    expect(labels[0]).toBe("Best match");
    expect(labels).toContain("Warmer option");
    expect(labels).toContain("Lighter option");
  });
});
describe("sharedWarnings", () => {
  const outfit = (warnings: string[]): Outfit => ({
    id: "outfit",
    label: "Best match",
    items: [],
    reasons: [],
    warnings,
    missing: [],
    warmth: 0,
    score: 0,
    feelsC: 0,
  });

  it("keeps a warning every outfit carries", () => {
    expect(
      sharedWarnings([outfit(["Add footwear"]), outfit(["Add footwear", "Windy"])]),
    ).toEqual(["Add footwear"]);
  });

  it("drops a warning only some outfits carry", () => {
    expect(sharedWarnings([outfit(["Add footwear"]), outfit(["Windy"])])).toEqual(
      [],
    );
  });

  it("has nothing to share when there are no outfits", () => {
    expect(sharedWarnings([])).toEqual([]);
  });
});

describe("profileItem", () => {
  it("falls back to generic attributes for a type outside the catalogue", () => {
    const stored = item(
      "mystery",
      "Mystery piece",
      "spacesuit" as ClothingType,
      "top",
    );

    expect(profileItem(stored).warmth).toBe(
      profileItem(item("other-piece", "Other piece", "other", "top")).warmth,
    );
    expect(profileItem(stored).cues).toEqual([]);
  });
});

describe("degenerate and large wardrobes", () => {
  it("returns no outfit when the wardrobe has only one layer", () => {
    const result = recommendOutfits([hotDry], [
      item("tee", "Cotton tee", "t-shirt", "top"),
      item("linen", "Linen shirt", "shirt", "top"),
    ]);

    expect(result.days[0].outfits).toHaveLength(0);
    expect(result.days[0].warnings.join(" ")).toContain("top and one bottom");
  });

  it("does not force weather-ineligible items into an outfit", () => {
    const result = recommendOutfits([coldRain], [
      item("dress", "Summer dress", "dress", "full_body", ["thin"]),
      item("sandals", "Leather sandals", "sandals", "footwear"),
    ]);

    expect(result.days[0].outfits).toHaveLength(0);
  });

  it("keeps one outfit per core even when several outer layers fit", () => {
    const result = recommendOutfits([coldRain], [
      item("sweater", "Wool sweater", "sweater", "top", ["thick", "wool"]),
      item("jeans", "Blue jeans", "jeans", "bottom"),
      item("shell", "Rain shell", "rain-shell", "outerwear", ["waterproof"]),
      item("coat", "Winter coat", "coat", "outerwear", ["insulated"]),
      item("boots", "Rain boots", "boots", "footwear", ["waterproof"]),
    ]);

    expect(result.days[0].outfits).toHaveLength(1);
  });

  it("stays bounded and uses only wardrobe pieces for a large wardrobe", () => {
    const large: ClothingItem[] = [];

    for (let index = 0; index < 400; index += 1) {
      large.push(
        item(`top-${index}`, "Cotton tee", "t-shirt", "top", [
          index % 2 ? "thick" : "thin",
        ]),
        item(`bottom-${index}`, "Blue jeans", "jeans", "bottom"),
        item(`shoe-${index}`, "Canvas sneakers", "sneakers", "footwear"),
      );
    }

    const result = recommendOutfits([coldRain], large);
    const outfits = result.days[0].outfits;
    const wardrobeIds = new Set(large.map((entry) => entry.id));

    expect(result.wardrobeCount).toBe(1200);
    expect(outfits).toHaveLength(3);
    expect(new Set(outfits.map((outfit) => outfit.id)).size).toBe(3);

    for (const outfit of outfits) {
      expect(outfit.items.every((entry) => wardrobeIds.has(entry.id))).toBe(
        true,
      );
    }
  });
});

describe("style in the engine", () => {
  it("keeps the hot dry outfits that scored before style joined", () => {
    const result = recommendOutfits([hotDry], wardrobe);

    expect(result.days[0].outfits.map((outfit) => outfit.id)).toEqual([
      "Best match-regular-linen-shorts-no-outer-sneakers",
      "Another option-regular-tee-shorts-no-outer-sneakers",
      "Another option-dress-no-top-no-bottom-no-outer-sneakers",
    ]);
  });

  const setWardrobe: ClothingItem[] = [
    item("set-tee", "Set tee", "t-shirt", "top", ["thin"], "", "olive", "casual"),
    item("set-shorts", "Set shorts", "shorts", "bottom", ["thin"], "", "black", "casual"),
    item("set-sneakers", "Set sneakers", "sneakers", "footwear", ["lightweight"], "", "black", "casual"),
  ];
  const clashWardrobe: ClothingItem[] = [
    item("clash-tee", "Clash tee", "t-shirt", "top", ["thin"], "", "olive", "casual"),
    item("clash-shorts", "Clash shorts", "shorts", "bottom", ["thin"], "", "blue", "dressy"),
    item("clash-sneakers", "Clash sneakers", "sneakers", "footwear", ["lightweight"], "", "red", "dressy"),
  ];

  it("puts the outfit dressed as a set ahead of a clashing one", () => {
    const setResult = recommendOutfits([hotDry], setWardrobe);
    const clashResult = recommendOutfits([hotDry], clashWardrobe);
    const setBest = setResult.days[0].outfits[0];
    const clashBest = clashResult.days[0].outfits[0];

    expect(setBest.items.map((entry) => entry.name)).toContain("Set shorts");
    expect(clashBest.items.map((entry) => entry.name)).toContain(
      "Clash shorts",
    );
    expect(setBest.score).toBeGreaterThan(clashBest.score);
    expect(setBest.score - clashBest.score).toBeCloseTo(1.8);
  });

  it("lets 1.8 of style fail to cover a 2.0 warmth miss", () => {
    const mildStill = day({
      weatherCode: 3,
      feelsLikeMaxC: 13,
      feelsLikeMinC: 13,
      humidityMean: 55,
      rainChance: 0,
      precipitationMm: 0,
      windMaxKmh: 10,
      windGustKmh: 15,
      uvMax: 3,
    });
    const context = buildContext(mildStill);
    const top = item(
      "shared-top",
      "Olive sweater",
      "sweater",
      "top",
      ["wool"],
      "",
      "olive",
      "casual",
    );
    const shoes = item(
      "shared-shoes",
      "Black boots",
      "boots",
      "footwear",
      ["waterproof"],
      "",
      "black",
      "casual",
    );
    const bottomA = item(
      "bottom-a",
      "Dressy skirt",
      "skirt",
      "bottom",
      ["fitted", "loose"],
      "",
      "blue",
      "dressy",
    );
    const bottomB = item(
      "bottom-b",
      "Casual shorts",
      "shorts",
      "bottom",
      [],
      "",
      "black",
      "casual",
    );

    // A sits on the day's target as closely as a tenth can; B is exactly 1.0
    // colder and still inside the -1.2 window, so it is scored, not filtered.
    expect(context.targetBottom).toBeCloseTo(1.89);
    expect(profileItem(bottomA).warmth).toBe(1.8);
    expect(profileItem(bottomA).warmth - profileItem(bottomB).warmth).toBe(1);
    expect(Math.abs(profileItem(bottomA).warmth - context.targetBottom)).toBeLessThanOrEqual(0.1);
    expect(profileItem(bottomB).warmth).toBeGreaterThanOrEqual(
      context.targetBottom - 1.2,
    );
    expect(profileItem(bottomB).rain).toBe(profileItem(bottomA).rain);
    expect(profileItem(bottomB).breathability).toBe(
      profileItem(bottomA).breathability,
    );

    const floor = recommendOutfits([mildStill], [top, bottomA, shoes]);
    const ceiling = recommendOutfits([mildStill], [top, bottomB, shoes]);
    const floorBest = floor.days[0].outfits[0];
    const ceilingBest = ceiling.days[0].outfits[0];

    expect(styleFit([top, bottomA, shoes]).score).toBe(-0.9);
    expect(styleFit([top, bottomB, shoes]).score).toBe(0.9);
    expect(floorBest.items.map((entry) => entry.name)).toContain(
      "Dressy skirt",
    );
    expect(ceilingBest.items.map((entry) => entry.name)).toContain(
      "Casual shorts",
    );
    // The 2.0 warmth gap minus the 1.8 style swing leaves A ahead by 0.2.
    expect(floorBest.score).toBeGreaterThan(ceilingBest.score);
    expect(floorBest.score - ceilingBest.score).toBeCloseTo(0.2);
  });

  it("pushes the style sentence after the weather reasons", () => {
    const coldRainStill = day({
      weatherCode: 63,
      feelsLikeMaxC: 7,
      feelsLikeMinC: 7,
      humidityMean: 60,
      rainChance: 70,
      precipitationMm: 4,
      windMaxKmh: 10,
      windGustKmh: 15,
      uvMax: 1,
    });
    const context = buildContext(coldRainStill);
    const best = recommendOutfits([coldRainStill], [
      item("styled-sweater", "Olive sweater", "sweater", "top", ["wool"], "", "olive", "casual"),
      item("styled-jeans", "Black jeans", "jeans", "bottom", [], "", "black", "casual"),
      item("styled-shell", "Black shell", "rain-shell", "outerwear", ["waterproof"], "", "black", "casual"),
      item("styled-boots", "Black boots", "boots", "footwear", ["waterproof"], "", "black", "casual"),
    ]).days[0].outfits[0];

    expect(best.reasons).toEqual([
      `Rain-ready outer layer for a ${Math.round(context.rainRisk)}% chance.`,
      `Warm layers for a feels-like ${FEELS_TEMPERATURE_TOKEN} day.`,
      "One formality, and colours that sit together.",
    ]);
  });

  it("adds the style sentence last and leaves it out without facts", () => {
    const settled = day({
      feelsLikeMaxC: 13,
      feelsLikeMinC: 13,
      humidityMean: 55,
      rainChance: 5,
      precipitationMm: 0,
      windMaxKmh: 10,
      windGustKmh: 18,
      uvMax: 3,
    });
    const styled = recommendOutfits([settled], [
      item("styled-tee", "Olive tee", "t-shirt", "top", [], "", "olive", "casual"),
      item("styled-jeans", "Black jeans", "jeans", "bottom", [], "", "black", "casual"),
      item("styled-sneakers", "Black sneakers", "sneakers", "footwear", [], "", "black", "casual"),
    ]).days[0].outfits[0];
    const plain = recommendOutfits([settled], [
      item("plain-tee", "Plain tee", "t-shirt", "top"),
      item("plain-jeans", "Plain jeans", "jeans", "bottom"),
      item("plain-sneakers", "Plain sneakers", "sneakers", "footwear"),
    ]).days[0].outfits[0];

    expect(styled.reasons.at(-1)).toBe(
      "One formality, and colours that sit together.",
    );
    expect(plain.reasons).toEqual([
      `Layers matched to a feels-like ${FEELS_TEMPERATURE_TOKEN} day.`,
    ]);
  });
});
