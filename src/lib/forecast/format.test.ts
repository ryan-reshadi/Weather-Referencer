import { describe, expect, it } from "vitest";
import {
  calendarDate,
  longDate,
  temperature,
  uvLabel,
  weekday,
} from "./format";

describe("temperature", () => {
  it("rounds Celsius and converts Fahrenheit at known boundaries", () => {
    expect(temperature(0, "c")).toBe(0);
    expect(temperature(21.5, "c")).toBe(22);
    expect(temperature(0, "f")).toBe(32);
    expect(temperature(100, "f")).toBe(212);
    expect(temperature(-40, "f")).toBe(-40);
    expect(temperature(37.5, "f")).toBe(100);
  });
});

describe("uvLabel", () => {
  it("uses the documented UV thresholds", () => {
    expect(uvLabel(0)).toBe("Low");
    expect(uvLabel(2.9)).toBe("Low");
    expect(uvLabel(3)).toBe("Moderate");
    expect(uvLabel(5.9)).toBe("Moderate");
    expect(uvLabel(6)).toBe("High");
    expect(uvLabel(7.9)).toBe("High");
    expect(uvLabel(8)).toBe("Very high");
    expect(uvLabel(12)).toBe("Very high");
  });
});

describe("date formatting", () => {
  it("formats calendar dates in UTC without a timezone day shift", () => {
    expect(calendarDate("2026-12-06")).toBe("Dec 6");
    expect(calendarDate("2026-01-01")).toBe("Jan 1");
  });

  it("formats short and long weekday names", () => {
    expect(weekday("2026-12-06")).toBe("Sun");
    expect(weekday("2026-12-06", true)).toBe("Sunday");
    expect(weekday("2028-02-29")).toBe("Tue");
  });

  it("formats a full date label", () => {
    expect(longDate("2026-12-06")).toBe("Sunday, December 6");
  });
});
