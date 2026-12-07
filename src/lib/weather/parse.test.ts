import { describe, expect, it } from "vitest";
import { isValidCoordinates, parseCoordinates } from "./coordinates";
import { WeatherError } from "./errors";
import { parseAddresses, parseForecast, parseGeocoding } from "./parse";

const forecastPayload = {
  timezone: "America/New_York",
  daily: {
    time: ["2026-12-06", "2026-12-07"],
    weather_code: [61, 0],
    temperature_2m_max: [12.6, 15.4],
    temperature_2m_min: [6.2, 7.8],
    apparent_temperature_max: [10.6, 14.2],
    apparent_temperature_min: [4.4, 6.6],
    precipitation_probability_max: [20, 0],
    precipitation_sum: [0.4, 0],
    wind_speed_10m_max: [32.6, 8.2],
    wind_gusts_10m_max: [47.2, 13.8],
    uv_index_max: [6.4, 3.1],
  },
  hourly: {
    time: [
      "2026-12-06T00:00",
      "2026-12-06T12:00",
      "2026-12-07T00:00",
      "2026-12-07T12:00",
    ],
    relative_humidity_2m: [80, 90, 70, 80],
  },
};

describe("parseCoordinates", () => {
  it("parses valid coordinates and rejects missing or out-of-range values", () => {
    expect(parseCoordinates("40.6782", "-73.9442")).toEqual({
      latitude: 40.6782,
      longitude: -73.9442,
    });
    expect(parseCoordinates("0", "0")).toEqual({ latitude: 0, longitude: 0 });
    expect(parseCoordinates("", "10")).toBeNull();
    expect(parseCoordinates("  ", "10")).toBeNull();
    expect(parseCoordinates("not-a-number", "10")).toBeNull();
    expect(parseCoordinates("91", "10")).toBeNull();
    expect(parseCoordinates("10", "-181")).toBeNull();
  });

  it("validates coordinate bounds", () => {
    expect(isValidCoordinates(90, 180)).toBe(true);
    expect(isValidCoordinates(-90, -180)).toBe(true);
    expect(isValidCoordinates(90.1, 0)).toBe(false);
    expect(isValidCoordinates(0, 180.1)).toBe(false);
    expect(isValidCoordinates(Number.NaN, 0)).toBe(false);
  });
});

describe("parseForecast", () => {
  it("maps daily values, humidity, and a conservative rain chance", () => {
    const forecast = parseForecast(forecastPayload);

    expect(forecast.timezone).toBe("America/New_York");
    expect(forecast.days).toHaveLength(2);
    expect(forecast.days[0]).toMatchObject({
      date: "2026-12-06",
      condition: "Light rain",
      icon: "rain",
      tempMaxC: 13,
      tempMinC: 6,
      feelsLikeMaxC: 11,
      feelsLikeMinC: 4,
      humidityMean: 85,
      rainChance: 35,
      precipitationMm: 0.4,
      windMaxKmh: 33,
      windGustKmh: 47,
      uvMax: 6.4,
    });
    expect(forecast.days[1]).toMatchObject({
      date: "2026-12-07",
      condition: "Clear sky",
      icon: "sun",
      humidityMean: 75,
      rainChance: 0,
      precipitationMm: 0,
      windMaxKmh: 8,
      uvMax: 3.1,
    });
  });

  it("uses zero humidity when hourly data is absent", () => {
    const withoutHourly = { ...forecastPayload, hourly: undefined };
    const forecast = parseForecast(withoutHourly);

    expect(forecast.days.every((day) => day.humidityMean === 0)).toBe(true);
  });

  it("rejects an empty or malformed forecast payload", () => {
    expect(() =>
      parseForecast({
        ...forecastPayload,
        daily: { ...forecastPayload.daily, time: [] },
      }),
    ).toThrowError(expect.objectContaining({ code: "empty" }));

    expect(() => parseForecast({ timezone: "UTC" })).toThrowError(
      WeatherError,
    );
  });
});

describe("parseGeocoding", () => {
  it("maps location search results and falls back to the country code", () => {
    const locations = parseGeocoding({
      results: [
        {
          id: 1,
          name: "Portland",
          admin1: "Oregon",
          country: "United States",
          country_code: "US",
          latitude: 45.52,
          longitude: -122.68,
          timezone: "America/Los_Angeles",
        },
        {
          id: 2,
          name: "Portland",
          country_code: "AU",
          latitude: -38.35,
          longitude: 141.6,
        },
      ],
    });

    expect(locations[0]).toMatchObject({
      name: "Portland",
      admin1: "Oregon",
      country: "United States",
      countryCode: "US",
      timezone: "America/Los_Angeles",
    });
    expect(locations[1]).toMatchObject({
      country: "AU",
      countryCode: "AU",
      timezone: "auto",
    });
  });

  it("returns an empty list when there are no matches", () => {
    expect(parseGeocoding({})).toEqual([]);
  });

  it("rejects malformed location data", () => {
    expect(() => parseGeocoding({ results: [{ name: "Nowhere" }] })).toThrowError(
      WeatherError,
    );
  });
});
describe("parseForecast partial payloads", () => {
  it("keeps the forecast when the hourly block omits humidity", () => {
    const forecast = parseForecast({
      ...forecastPayload,
      hourly: { time: ["2026-12-06T00:00", "2026-12-06T12:00"] },
    });

    expect(forecast.days).toHaveLength(2);
    expect(forecast.days.every((day) => day.humidityMean === 0)).toBe(true);
  });

  it("falls back per day when a daily series is shorter than the dates", () => {
    const forecast = parseForecast({
      ...forecastPayload,
      daily: {
        ...forecastPayload.daily,
        weather_code: [61],
        precipitation_sum: [3.4],
      },
    });

    expect(forecast.days).toHaveLength(2);
    expect(forecast.days[0]).toMatchObject({
      weatherCode: 61,
      rainChance: 65,
      precipitationMm: 3.4,
    });
    expect(forecast.days[1]).toMatchObject({
      weatherCode: 3,
      condition: "Overcast",
      icon: "cloud",
      rainChance: 0,
      precipitationMm: 0,
    });
  });

  it("reports no forecast instead of zero degree days", () => {
    expect(() =>
      parseForecast({
        ...forecastPayload,
        daily: {
          ...forecastPayload.daily,
          temperature_2m_max: [],
          temperature_2m_min: [],
        },
      }),
    ).toThrowError(expect.objectContaining({ code: "empty" }));
  });

  it("reports no forecast when only the minimum temperatures are missing", () => {
    expect(() =>
      parseForecast({
        ...forecastPayload,
        daily: { ...forecastPayload.daily, temperature_2m_min: [] },
      }),
    ).toThrowError(expect.objectContaining({ code: "empty" }));
  });
});

describe("parseGeocoding without country fields", () => {
  it("leaves the country blank when the service omits it", () => {
    const [location] = parseGeocoding({
      results: [{ id: 3, name: "Somewhere", latitude: 1, longitude: 2 }],
    });

    expect(location).toMatchObject({
      country: "",
      countryCode: "",
      timezone: "auto",
      admin1: undefined,
    });
  });
});

describe("parseAddresses", () => {
  function feature(properties: Record<string, unknown>, coordinates = [-122.08, 37.42]) {
    return { geometry: { type: "Point", coordinates }, properties };
  }

  it("builds an exact street address with its city", () => {
    const [location] = parseAddresses({
      features: [
        feature({
          osm_type: "N",
          osm_id: 2192620021,
          housenumber: "1600",
          street: "Amphitheatre Parkway",
          name: "Googleplex",
          city: "Mountain View",
          state: "California",
          country: "United States",
          countrycode: "US",
        }),
      ],
    });

    expect(location).toEqual({
      id: "N2192620021",
      name: "1600 Amphitheatre Parkway",
      admin1: "Mountain View",
      country: "United States",
      countryCode: "US",
      latitude: 37.42,
      longitude: -122.08,
      timezone: "auto",
    });
  });

  it("uses the street name and state when a result has no city", () => {
    const [location] = parseAddresses({
      features: [
        feature({
          osm_type: "W",
          osm_id: 42,
          name: "Baker Street",
          street: "Baker Street",
          state: "England",
          countrycode: "GB",
        }),
      ],
    });

    expect(location).toMatchObject({
      id: "W42",
      name: "Baker Street",
      admin1: "England",
      country: "GB",
      countryCode: "GB",
    });
  });

  it("falls back to coordinates for the id and to the street for the name", () => {
    const [location] = parseAddresses({
      features: [feature({ street: "Elm Road" }, [2.35, 48.85])],
    });

    expect(location).toEqual({
      id: "48.85,2.35",
      name: "Elm Road",
      admin1: undefined,
      country: "",
      countryCode: "",
      latitude: 48.85,
      longitude: 2.35,
      timezone: "auto",
    });
  });

  it("prefers the place name when the house number has no street", () => {
    const [location] = parseAddresses({
      features: [
        feature({
          osm_id: 99,
          housenumber: "12",
          name: "The Old Mill",
          city: "Lyon",
          country: "France",
        }),
      ],
    });

    expect(location).toMatchObject({
      id: "osm99",
      name: "The Old Mill",
      admin1: "Lyon",
      country: "France",
      countryCode: "",
    });
  });

  it("drops unnamed results and reports malformed payloads", () => {
    expect(
      parseAddresses({ features: [feature({ osm_id: 7, countrycode: "FR" })] }),
    ).toEqual([]);
    expect(parseAddresses({})).toEqual([]);
    expect(() =>
      parseAddresses({ features: [{ properties: { name: "Nowhere" } }] }),
    ).toThrowError(WeatherError);
  });
});
