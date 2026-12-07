import { describe, expect, it } from "vitest";
import { activeDayIndex } from "./selection";

describe("activeDayIndex", () => {
  it("keeps an in-range selection", () => {
    expect(activeDayIndex(5, 0)).toBe(0);
    expect(activeDayIndex(5, 4)).toBe(4);
  });

  it("falls back to the first day when the forecast is shorter", () => {
    expect(activeDayIndex(3, 4)).toBe(0);
  });

  it("falls back for negative indexes", () => {
    expect(activeDayIndex(5, -1)).toBe(0);
  });
});
