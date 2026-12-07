import { describe, expect, it } from "vitest";
import { readLocationSearchResponse } from "./location-search";

const PORTLAND = {
  id: 1,
  name: "Portland",
  country: "United States",
  countryCode: "US",
  latitude: 45.52,
  longitude: -122.68,
};

describe("readLocationSearchResponse", () => {
  it("reports an expired session instead of a generic failure", () => {
    expect(readLocationSearchResponse(401, { error: "Unauthorized" })).toEqual({
      status: "expired",
    });
  });

  it("separates upstream failures from expired sessions", () => {
    expect(readLocationSearchResponse(400, { error: "invalid" })).toEqual({
      status: "error",
    });
    expect(readLocationSearchResponse(502, { error: "unavailable" })).toEqual({
      status: "error",
    });
    expect(readLocationSearchResponse(500, null)).toEqual({ status: "error" });
  });

  it("returns the result list", () => {
    expect(
      readLocationSearchResponse(200, { results: [PORTLAND] }),
    ).toEqual({ status: "results", results: [PORTLAND] });
  });

  it("treats empty and malformed payloads as no matches", () => {
    expect(readLocationSearchResponse(200, {})).toEqual({
      status: "results",
      results: [],
    });
    expect(readLocationSearchResponse(200, null)).toEqual({
      status: "results",
      results: [],
    });
    expect(readLocationSearchResponse(200, { results: "Portland" })).toEqual({
      status: "results",
      results: [],
    });
  });
});
