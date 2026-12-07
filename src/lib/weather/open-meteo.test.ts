import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { WeatherError } from "./errors";
import { getForecast, searchLocations } from "./open-meteo";

const fetchMock = vi.fn();

const forecastPayload = {
  timezone: "America/Los_Angeles",
  daily: {
    time: ["2026-12-06"],
    weather_code: [3],
    temperature_2m_max: [11.4],
    temperature_2m_min: [5.6],
    apparent_temperature_max: [9.2],
    apparent_temperature_min: [3.4],
    precipitation_probability_max: [25],
    precipitation_sum: [0.6],
    wind_speed_10m_max: [18.2],
    wind_gusts_10m_max: [31.8],
    uv_index_max: [2.6],
  },
};

const locationPayload = {
  results: [
    {
      id: 5746545,
      name: "Portland",
      admin1: "Oregon",
      country: "United States",
      country_code: "US",
      latitude: 45.52345,
      longitude: -122.67621,
    },
  ],
};

function jsonResponse(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

async function getError(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    return error;
  }

  throw new Error("Expected the request to reject.");
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("getForecast", () => {
  it("requests the expected Open-Meteo fields and returns the parsed forecast", async () => {
    fetchMock.mockResolvedValue(jsonResponse(forecastPayload));

    const forecast = await getForecast(45.52345, -122.67621);

    expect(forecast.days).toHaveLength(1);
    expect(forecast.days[0]).toMatchObject({
      date: "2026-12-06",
      condition: "Overcast",
      tempMaxC: 11,
      tempMinC: 6,
      humidityMean: 0,
      rainChance: 35,
      precipitationMm: 0.6,
    });

    const [url, init] = fetchMock.mock.calls[0] as [
      string,
      {
        headers: Record<string, string>;
        next: { revalidate: number };
        signal: AbortSignal;
      },
    ];
    const requestUrl = new URL(url);

    expect(requestUrl.origin).toBe("https://api.open-meteo.com");
    expect(requestUrl.pathname).toBe("/v1/forecast");
    expect(requestUrl.searchParams.get("latitude")).toBe("45.5234");
    expect(requestUrl.searchParams.get("longitude")).toBe("-122.6762");
    expect(requestUrl.searchParams.get("forecast_days")).toBe("5");
    expect(requestUrl.searchParams.get("timezone")).toBe("auto");
    expect(init).toMatchObject({
      headers: { Accept: "application/json" },
      next: { revalidate: 1_800 },
    });
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("rejects invalid coordinates without calling the network", async () => {
    const error = await getError(getForecast(91, 0));

    expect(error).toBeInstanceOf(WeatherError);
    expect(error).toMatchObject({
      message: "Those coordinates are not valid.",
      code: "invalid",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("maps a non-OK upstream response to a weather error", async () => {
    fetchMock.mockResolvedValue(new Response("upstream unavailable", { status: 503 }));

    const error = await getError(getForecast(45, -122));

    expect(error).toBeInstanceOf(WeatherError);
    expect(error).toMatchObject({
      message: "The weather service returned an error.",
      code: "upstream",
    });
  });

  it("maps a network rejection to a weather error", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));

    const error = await getError(getForecast(45, -122));

    expect(error).toBeInstanceOf(WeatherError);
    expect(error).toMatchObject({
      message: "The weather service could not be reached.",
      code: "upstream",
    });
  });

  it("maps malformed JSON and malformed payloads to weather errors", async () => {
    fetchMock.mockResolvedValueOnce(new Response("{", { status: 200 }));
    const invalidJson = await getError(getForecast(45, -122));
    expect(invalidJson).toBeInstanceOf(WeatherError);
    expect(invalidJson).toMatchObject({
      message: "The weather service returned invalid data.",
    });

    fetchMock.mockResolvedValueOnce(jsonResponse({ timezone: "UTC" }));
    const invalidPayload = await getError(getForecast(45, -122));
    expect(invalidPayload).toBeInstanceOf(WeatherError);
    expect(invalidPayload).toMatchObject({
      message: "The forecast service returned unexpected data.",
    });
  });

  it("reports an empty forecast as empty rather than as a generic error", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        ...forecastPayload,
        daily: Object.fromEntries(
          Object.entries(forecastPayload.daily).map(([key]) => [key, []]),
        ),
      }),
    );

    const error = await getError(getForecast(45, -122));

    expect(error).toBeInstanceOf(WeatherError);
    expect(error).toMatchObject({
      message: "No forecast is available for that place.",
      code: "empty",
    });
  });
});

describe("searchLocations", () => {
  it("trims the query, requests five matches, and maps the results", async () => {
    fetchMock.mockResolvedValue(jsonResponse(locationPayload));

    const locations = await searchLocations("  Portland  ");

    expect(locations).toEqual([
      {
        id: 5746545,
        name: "Portland",
        admin1: "Oregon",
        country: "United States",
        countryCode: "US",
        latitude: 45.52345,
        longitude: -122.67621,
      },
    ]);

    const [url, init] = fetchMock.mock.calls[0] as [
      string,
      { next: { revalidate: number }; signal: AbortSignal },
    ];
    const requestUrl = new URL(url);

    expect(requestUrl.origin).toBe("https://geocoding-api.open-meteo.com");
    expect(requestUrl.searchParams.get("name")).toBe("Portland");
    expect(requestUrl.searchParams.get("count")).toBe("5");
    expect(init).toMatchObject({ next: { revalidate: 86_400 } });
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("returns no results for short queries without calling the network", async () => {
    await expect(searchLocations(" a ")).resolves.toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns an empty list for an empty upstream result set", async () => {
    fetchMock.mockResolvedValue(jsonResponse({}));

    await expect(searchLocations("Portland")).resolves.toEqual([]);
  });

  it("maps upstream failures and malformed data to weather errors", async () => {
    fetchMock.mockResolvedValueOnce(new Response("bad gateway", { status: 502 }));
    const upstreamError = await getError(searchLocations("Portland"));
    expect(upstreamError).toBeInstanceOf(WeatherError);
    expect(upstreamError).toMatchObject({
      message: "The weather service returned an error.",
    });

    fetchMock.mockResolvedValueOnce(jsonResponse({ results: [{ name: "Portland" }] }));
    const malformedError = await getError(searchLocations("Portland"));
    expect(malformedError).toBeInstanceOf(WeatherError);
    expect(malformedError).toMatchObject({
      message: "The location service returned unexpected data.",
    });
  });

  it("maps a network rejection to a weather error", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));

    const error = await getError(searchLocations("Portland"));

    expect(error).toBeInstanceOf(WeatherError);
    expect(error).toMatchObject({
      message: "The weather service could not be reached.",
    });
  });
});
