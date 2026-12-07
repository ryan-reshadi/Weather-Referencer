import "server-only";

import { isValidCoordinates } from "./coordinates";
import { WeatherError } from "./errors";
import { parseForecast, parseGeocoding } from "./parse";
import type { Forecast, Location } from "./types";

export { WeatherError };

const GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search";
const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";
const REQUEST_TIMEOUT_MS = 8_000;

async function fetchJson(url: string, revalidate: number) {
  let response: Response;

  try {
    response = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      next: { revalidate },
    });
  } catch {
    throw new WeatherError("The weather service could not be reached.");
  }

  if (!response.ok) {
    throw new WeatherError("The weather service returned an error.");
  }

  try {
    return (await response.json()) as unknown;
  } catch {
    throw new WeatherError("The weather service returned invalid data.");
  }
}

export async function searchLocations(query: string): Promise<Location[]> {
  const trimmed = query.trim();

  if (trimmed.length < 2) {
    return [];
  }

  const params = new URLSearchParams({
    name: trimmed,
    count: "5",
    language: "en",
    format: "json",
  });

  const payload = await fetchJson(`${GEOCODING_URL}?${params}`, 86_400);
  return parseGeocoding(payload);
}

export async function getForecast(
  latitude: number,
  longitude: number,
): Promise<Forecast> {
  if (!isValidCoordinates(latitude, longitude)) {
    throw new WeatherError("Those coordinates are not valid.", "invalid");
  }

  const params = new URLSearchParams({
    latitude: latitude.toFixed(4),
    longitude: longitude.toFixed(4),
    daily: [
      "weather_code",
      "temperature_2m_max",
      "temperature_2m_min",
      "apparent_temperature_max",
      "apparent_temperature_min",
      "precipitation_probability_max",
      "precipitation_sum",
      "wind_speed_10m_max",
      "wind_gusts_10m_max",
      "uv_index_max",
    ].join(","),
    hourly: "relative_humidity_2m",
    forecast_days: "5",
    timezone: "auto",
    temperature_unit: "celsius",
    wind_speed_unit: "kmh",
    precipitation_unit: "mm",
  });

  const payload = await fetchJson(`${FORECAST_URL}?${params}`, 1_800);
  return parseForecast(payload);
}
