import type { TemperatureUnit } from "@/lib/forecast/format";

export const TEMPERATURE_UNIT_COOKIE = "temperature-unit";

export const TEMPERATURE_UNITS = [
  { value: "c", label: "Celsius", symbol: "°C" },
  { value: "f", label: "Fahrenheit", symbol: "°F" },
] as const satisfies ReadonlyArray<{
  value: TemperatureUnit;
  label: string;
  symbol: string;
}>;

/** Anything other than the explicit Fahrenheit value falls back to Celsius. */
export function parseTemperatureUnit(value: unknown): TemperatureUnit {
  return value === "f" ? "f" : "c";
}
