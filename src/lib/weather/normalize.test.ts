import { describe, expect, it } from "vitest";
import { aggregateHumidity } from "./normalize";

describe("aggregateHumidity", () => {
  it("averages the readings of each day", () => {
    const humidity = aggregateHumidity(
      ["2026-12-06T00:00", "2026-12-06T12:00", "2026-12-07T00:00"],
      [80, 90, 70],
    );

    expect([...humidity]).toEqual([
      ["2026-12-06", 85],
      ["2026-12-07", 70],
    ]);
  });

  it("skips hours without a reading", () => {
    const humidity = aggregateHumidity(
      ["2026-12-06T00:00", "2026-12-06T12:00"],
      [null, 60],
    );

    expect(humidity.get("2026-12-06")).toBe(60);
  });

  it("returns nothing when there are no hours", () => {
    expect(aggregateHumidity([], []).size).toBe(0);
  });
});
