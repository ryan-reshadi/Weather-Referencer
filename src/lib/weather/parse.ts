import { z } from "zod";
import { WeatherError } from "./errors";
import { aggregateHumidity } from "./normalize";
import type { DailyForecast, Forecast, Location } from "./types";
import { describeWeatherCode } from "./wmo";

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

const photonSchema = z.object({
  features: z
    .array(
      z.object({
        geometry: z.object({
          coordinates: z.tuple([z.number(), z.number()]),
        }),
        properties: z.object({
          osm_type: z.string().optional(),
          osm_id: z.number().optional(),
          name: z.string().optional(),
          housenumber: z.string().optional(),
          street: z.string().optional(),
          city: z.string().optional(),
          state: z.string().optional(),
          country: z.string().optional(),
          countrycode: z.string().optional(),
        }),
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
      relative_humidity_2m: z.array(z.number().nullable()).optional(),
    })
    .optional(),
});

function numeric(value: number | null | undefined, fallback = 0) {
  return value != null && Number.isFinite(value) ? value : fallback;
}

export function parseGeocoding(payload: unknown): Location[] {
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

function addressName(properties: {
  housenumber?: string;
  street?: string;
  name?: string;
}) {
  if (properties.housenumber && properties.street) {
    return `${properties.housenumber} ${properties.street}`;
  }

  return properties.name ?? properties.street;
}

/** Photon answers in GeoJSON, with the city and state under separate keys. */
export function parseAddresses(payload: unknown): Location[] {
  const parsed = photonSchema.safeParse(payload);

  if (!parsed.success) {
    throw new WeatherError("The location service returned unexpected data.");
  }

  return (parsed.data.features ?? []).flatMap((feature) => {
    const { properties } = feature;
    const name = addressName(properties);

    if (!name) return [];

    const [longitude, latitude] = feature.geometry.coordinates;

    return [
      {
        id:
          properties.osm_id != null
            ? `${properties.osm_type ?? "osm"}${properties.osm_id}`
            : `${latitude},${longitude}`,
        name,
        admin1: properties.city ?? properties.state,
        country: properties.country ?? properties.countrycode ?? "",
        countryCode: properties.countrycode ?? "",
        latitude,
        longitude,
        timezone: "auto",
      },
    ];
  });
}

export function parseForecast(payload: unknown): Forecast {
  const parsed = forecastSchema.safeParse(payload);

  if (!parsed.success) {
    throw new WeatherError("The forecast service returned unexpected data.");
  }

  const { daily, hourly, timezone } = parsed.data;
  const hasDailyTemperatures =
    daily.temperature_2m_max.length > 0 && daily.temperature_2m_min.length > 0;

  if (!daily.time.length || !hasDailyTemperatures) {
    throw new WeatherError("No forecast is available for that place.", "empty");
  }

  const humidityByDate =
    hourly && hourly.relative_humidity_2m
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
