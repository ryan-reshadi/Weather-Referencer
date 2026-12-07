import { describe, expect, it } from "vitest";
import { firstParam } from "./search-params";

describe("firstParam", () => {
  it("passes a single value through", () => {
    expect(firstParam("/forecast")).toBe("/forecast");
  });

  it("takes the first of a repeated value", () => {
    expect(firstParam(["https://example.com", "/wardrobe"])).toBe(
      "https://example.com",
    );
  });

  it("returns undefined for missing or empty values", () => {
    expect(firstParam(undefined)).toBeUndefined();
    expect(firstParam([])).toBeUndefined();
  });
});
