import { describe, expect, it } from "vitest";
import { mergeLocations } from "./location-merge";
import type { Location } from "./types";

const portland: Location = {
  id: 5746545,
  name: "Portland",
  admin1: "Oregon",
  country: "United States",
  countryCode: "US",
  latitude: 45.52345,
  longitude: -122.67621,
  timezone: "America/Los_Angeles",
};

const portlandAddress: Location = {
  id: "R186579",
  name: "Portland",
  admin1: "Oregon",
  country: "United States",
  countryCode: "US",
  latitude: 45.5202471,
  longitude: -122.674194,
  timezone: "auto",
};

const googleplex: Location = {
  id: "N2192620021",
  name: "1600 Amphitheatre Parkway",
  admin1: "Mountain View",
  country: "United States",
  countryCode: "US",
  latitude: 37.4217636,
  longitude: -122.084614,
  timezone: "auto",
};

describe("mergeLocations", () => {
  it("keeps place matches first and appends distinct addresses", () => {
    expect(mergeLocations([portland], [googleplex])).toEqual([
      portland,
      googleplex,
    ]);
  });

  it("drops an address that repeats a place label", () => {
    expect(mergeLocations([portland], [portlandAddress])).toEqual([portland]);
  });

  it("caps the combined list at the limit", () => {
    const results = mergeLocations([], [googleplex, portland, portlandAddress], 2);

    expect(results).toHaveLength(2);
    expect(results[0]).toBe(googleplex);
  });

  it("keeps an overfull place list within the limit", () => {
    const results = mergeLocations(
      [portland, googleplex, portlandAddress, portland],
      [googleplex],
      2,
    );

    expect(results).toHaveLength(2);
    expect(results).toEqual([portland, googleplex]);
  });

  it("returns the places unchanged when there are no addresses", () => {
    expect(mergeLocations([portland], [])).toEqual([portland]);
  });
});
