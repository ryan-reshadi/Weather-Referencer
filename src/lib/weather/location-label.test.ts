import { describe, expect, it } from "vitest";
import { locationLabel, locationSearchPath } from "./location-label";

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
