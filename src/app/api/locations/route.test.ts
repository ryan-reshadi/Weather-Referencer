import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSessionFromRequest: vi.fn(),
  searchLocations: vi.fn(),
}));

vi.mock("@/lib/session", () => ({
  getSessionFromRequest: mocks.getSessionFromRequest,
}));

vi.mock("@/lib/weather/open-meteo", async () => {
  const { WeatherError } = await import("@/lib/weather/errors");
  return { searchLocations: mocks.searchLocations, WeatherError };
});

import { GET } from "./route";
import { WeatherError } from "@/lib/weather/errors";

function request(query = "Portland") {
  return new Request(
    `http://localhost/api/locations?q=${encodeURIComponent(query)}`,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getSessionFromRequest.mockResolvedValue({ user: { id: "user-1" } });
  mocks.searchLocations.mockResolvedValue([]);
});

describe("GET /api/locations", () => {
  it("rejects unsigned requests before searching", async () => {
    mocks.getSessionFromRequest.mockResolvedValueOnce(null);

    const response = await GET(request());

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({ error: "Unauthorized" });
    expect(mocks.searchLocations).not.toHaveBeenCalled();
  });

  it("returns cached location results for a valid query", async () => {
    const locations = [
      {
        id: 1,
        name: "Portland",
        admin1: "Oregon",
        country: "United States",
        countryCode: "US",
        latitude: 45.52,
        longitude: -122.68,
        timezone: "America/Los_Angeles",
      },
    ];
    mocks.searchLocations.mockResolvedValueOnce(locations);

    const response = await GET(request());

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe(
      "private, max-age=3600",
    );
    await expect(response.json()).resolves.toEqual({ results: locations });
    expect(mocks.searchLocations).toHaveBeenCalledWith("Portland");
  });

  it("returns an empty result for a query that is too short", async () => {
    const response = await GET(request("P"));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ results: [] });
    expect(mocks.searchLocations).not.toHaveBeenCalled();
  });

  it("returns an empty result when the provider has no matches", async () => {
    mocks.searchLocations.mockResolvedValueOnce([]);

    const response = await GET(request());

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ results: [] });
  });

  it("maps weather failures to 502 without leaking upstream details", async () => {
    mocks.searchLocations.mockRejectedValueOnce(
      new WeatherError("upstream exploded"),
    );

    const response = await GET(request());

    expect(response.status).toBe(502);
    await expect(response.json()).resolves.toEqual({
      error: "Location search is temporarily unavailable.",
    });
  });

  it("maps unexpected failures to 500", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    mocks.searchLocations.mockRejectedValueOnce(new Error("database down"));

    const response = await GET(request());

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({
      error: "Location search is temporarily unavailable.",
    });
    expect(consoleError).toHaveBeenCalled();
    consoleError.mockRestore();
  });
});
describe("GET /api/locations without a query", () => {
  it("returns an empty result instead of searching", async () => {
    const response = await GET(new Request("http://localhost/api/locations"));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ results: [] });
    expect(mocks.searchLocations).not.toHaveBeenCalled();
  });
});
