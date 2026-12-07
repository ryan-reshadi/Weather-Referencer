import { describe, expect, it } from "vitest";
import { WeatherError, weatherErrorMessage } from "./errors";

describe("weatherErrorMessage", () => {
  it("shows the weather service message when available", () => {
    expect(
      weatherErrorMessage(
        new WeatherError("The weather service could not be reached."),
      ),
    ).toBe("The weather service could not be reached.");
  });

  it("falls back for unexpected failures", () => {
    expect(weatherErrorMessage(new Error("database down"))).toBe(
      "The forecast could not be loaded right now.",
    );
  });
});
