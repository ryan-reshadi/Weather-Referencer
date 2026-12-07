import "server-only";

import { isValidCoordinates } from "./coordinates";
import { WeatherError } from "./errors";
import { fetchJson } from "./fetch-json";
import { parseForecast, parseGeocoding } from "./parse";
import type { Forecast, Location } from "./types";

const GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search";
const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";
const REQUEST_TIMEOUT_MS = 8_000;
const SERVICE = "The weather service";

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

  const payload = await fetchJson(`${GEOCODING_URL}?${params}`, {
    revalidate: 86_400,
    timeoutMs: REQUEST_TIMEOUT_MS,
    service: SERVICE,
  });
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

  const payload = await fetchJson(`${FORECAST_URL}?${params}`, {
    revalidate: 1_800,
    timeoutMs: REQUEST_TIMEOUT_MS,
    service: SERVICE,
  });
  return parseForecast(payload);
}
