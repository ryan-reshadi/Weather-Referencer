import { describe, expect, it } from "vitest";
import { aggregateHumidity } from "./normalize";
import { describeWeatherCode } from "./wmo";

describe("aggregateHumidity", () => {
  it("averages hourly humidity into local calendar days", () => {
    const result = aggregateHumidity(
      [
        "2026-12-06T00:00",
        "2026-12-06T12:00",
        "2026-12-07T00:00",
        "2026-12-07T12:00",
      ],
      [60, 80, 50, null],
    );

    expect(result.get("2026-12-06")).toBe(70);
    expect(result.get("2026-12-07")).toBe(50);
  });

  it("ignores missing values", () => {
    const result = aggregateHumidity(
      ["2026-12-06T00:00", "2026-12-06T01:00"],
      [null, 74],
    );

    expect(result.get("2026-12-06")).toBe(74);
  });
});

describe("describeWeatherCode", () => {
  it("maps rain and snow codes", () => {
    expect(describeWeatherCode(61)).toMatchObject({
      label: "Light rain",
      icon: "rain",
      rain: true,
    });
    expect(describeWeatherCode(75)).toMatchObject({
      label: "Heavy snow",
      icon: "snow",
      snow: true,
    });
  });

  it("falls back for unknown codes", () => {
    expect(describeWeatherCode(999).label).toBe("Mixed conditions");
  });
});
