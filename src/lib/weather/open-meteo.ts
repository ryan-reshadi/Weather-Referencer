import "server-only";

import { z } from "zod";
import { aggregateHumidity } from "./normalize";
import { describeWeatherCode } from "./wmo";
import type { DailyForecast, Forecast, Location } from "./types";

const GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search";
const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";
const REQUEST_TIMEOUT_MS = 8_000;

const geocodingSchema = z.object({
  results: z
    .array(
      z.object({
        id: z.number(),
        name: z.string(),
        latitude: z.number(),
        longitude: z.number(),
        country_code: z.string().optional(),
        country: z.string().optional(),
        admin1: z.string().optional(),
        timezone: z.string().optional(),
      }),
    )
    .optional(),
});

const forecastSchema = z.object({
  timezone: z.string(),
  daily: z.object({
    time: z.array(z.string()),
    weather_code: z.array(z.number()),
    temperature_2m_max: z.array(z.number()),
    temperature_2m_min: z.array(z.number()),
    apparent_temperature_max: z.array(z.number()),
    apparent_temperature_min: z.array(z.number()),
    precipitation_probability_max: z.array(z.number().nullable()),
    precipitation_sum: z.array(z.number().nullable()),
    wind_speed_10m_max: z.array(z.number().nullable()),
    wind_gusts_10m_max: z.array(z.number().nullable()),
    uv_index_max: z.array(z.number().nullable()),
  }),
  hourly: z
    .object({
      time: z.array(z.string()),
      relative_humidity_2m: z.array(z.number().nullable()),
    })
    .optional(),
});

export class WeatherError extends Error {
  constructor(
    message: string,
    readonly code: "upstream" | "invalid" | "empty" = "upstream",
  ) {
    super(message);
    this.name = "WeatherError";
  }
}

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

  return response.json() as Promise<unknown>;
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
  const parsed = geocodingSchema.safeParse(payload);

  if (!parsed.success) {
    throw new WeatherError("The location service returned unexpected data.");
  }

  return (parsed.data.results ?? []).map((result) => ({
    id: result.id,
    name: result.name,
    admin1: result.admin1,
    country: result.country ?? result.country_code ?? "",
    countryCode: result.country_code ?? "",
    latitude: result.latitude,
    longitude: result.longitude,
    timezone: result.timezone ?? "auto",
  }));
}

function numeric(value: number | null | undefined, fallback = 0) {
  return value != null && Number.isFinite(value) ? value : fallback;
}

export async function getForecast(
  latitude: number,
  longitude: number,
): Promise<Forecast> {
  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    Math.abs(latitude) > 90 ||
    Math.abs(longitude) > 180
  ) {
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
  const parsed = forecastSchema.safeParse(payload);

  if (!parsed.success) {
    throw new WeatherError("The forecast service returned unexpected data.");
  }

  const { daily, hourly, timezone } = parsed.data;

  if (!daily.time.length) {
    throw new WeatherError("No forecast is available for that place.", "empty");
  }

  const humidityByDate = hourly
    ? aggregateHumidity(hourly.time, hourly.relative_humidity_2m)
    : new Map<string, number>();

  const days: DailyForecast[] = daily.time.map((date, index) => {
    const code = numeric(daily.weather_code[index], 3);
    const condition = describeWeatherCode(code);
    const precipitation = numeric(daily.precipitation_sum[index]);
    const humidity = humidityByDate.get(date) ?? 0;
    const rainChance = Math.round(
      numeric(daily.precipitation_probability_max[index]),
    );

    return {
      date,
      weatherCode: code,
      condition: condition.label,
      icon: condition.icon,
      tempMaxC: Math.round(numeric(daily.temperature_2m_max[index])),
      tempMinC: Math.round(numeric(daily.temperature_2m_min[index])),
      feelsLikeMaxC: Math.round(
        numeric(daily.apparent_temperature_max[index]),
      ),
      feelsLikeMinC: Math.round(
        numeric(daily.apparent_temperature_min[index]),
      ),
      humidityMean: humidity,
      rainChance: Math.max(
        rainChance,
        precipitation >= 2 ? 65 : precipitation > 0.2 ? 35 : 0,
      ),
      precipitationMm: Math.round(precipitation * 10) / 10,
      windMaxKmh: Math.round(numeric(daily.wind_speed_10m_max[index])),
      windGustKmh: Math.round(numeric(daily.wind_gusts_10m_max[index])),
      uvMax: Math.round(numeric(daily.uv_index_max[index]) * 10) / 10,
      timezone,
    };
  });

  return { timezone, days };
}
