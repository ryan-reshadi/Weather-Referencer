import { describe, expect, it } from "vitest";
import {
  forecastPath,
  locationLabel,
  locationSearchPath,
} from "./location-label";

describe("locationLabel", () => {
  it("combines the place, region, and country code", () => {
    expect(
      locationLabel({
        name: "Portland",
        admin1: "Oregon",
        countryCode: "US",
      }),
    ).toBe("Portland, Oregon, US");
  });

  it("omits missing optional regions", () => {
    expect(
      locationLabel({ name: "Portland", countryCode: "AU" }),
    ).toBe("Portland, AU");
  });

  it("ignores empty segments instead of leaving separators", () => {
    expect(
      locationLabel({ name: "", admin1: "Oregon", countryCode: "US" }),
    ).toBe("Oregon, US");
  });
});

describe("forecastPath", () => {
  it("builds the URL-backed forecast link for a place", () => {
    expect(
      forecastPath({
        latitude: 51.5,
        longitude: -0.12,
        label: "London, England, GB",
      }),
    ).toBe("/forecast?lat=51.5&lon=-0.12&label=London%2C+England%2C+GB");
  });

  it("keeps negative and fractional coordinates intact", () => {
    expect(
      forecastPath({ latitude: -33.8688, longitude: 151.2093, label: "Sydney" }),
    ).toBe("/forecast?lat=-33.8688&lon=151.2093&label=Sydney");
  });
});

describe("locationSearchPath", () => {
  it("encodes spaces, punctuation, and unicode in the query", () => {
    expect(locationSearchPath("New York & Co")).toBe(
      "/api/locations?q=New%20York%20%26%20Co",
    );
    expect(locationSearchPath("Zürich")).toBe(
      "/api/locations?q=Z%C3%BCrich",
    );
  });

  it("keeps an empty query explicit", () => {
    expect(locationSearchPath("")).toBe("/api/locations?q=");
  });
});
