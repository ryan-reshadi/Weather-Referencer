import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSessionFromRequest: vi.fn(),
  searchLocations: vi.fn(),
  searchAddresses: vi.fn(),
}));

vi.mock("@/lib/session", () => ({
  getSessionFromRequest: mocks.getSessionFromRequest,
}));

vi.mock("@/lib/weather/open-meteo", async () => {
  const { WeatherError } = await import("@/lib/weather/errors");
  return { searchLocations: mocks.searchLocations, WeatherError };
});

vi.mock("@/lib/weather/address-search", () => ({
  searchAddresses: mocks.searchAddresses,
}));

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
  mocks.searchAddresses.mockResolvedValue([]);
});

describe("GET /api/locations", () => {
  it("rejects unsigned requests before searching", async () => {
    mocks.getSessionFromRequest.mockResolvedValueOnce(null);

    const response = await GET(request());

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({ error: "Unauthorized" });
    expect(mocks.searchLocations).not.toHaveBeenCalled();
    expect(mocks.searchAddresses).not.toHaveBeenCalled();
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

  it("adds address matches after place matches", async () => {
    const address = {
      id: "N2192620021",
      name: "1600 Amphitheatre Parkway",
      admin1: "Mountain View",
      country: "United States",
      countryCode: "US",
      latitude: 37.4217636,
      longitude: -122.084614,
      timezone: "auto",
    };
    const places = [
      {
        id: 5375480,
        name: "Mountain View",
        admin1: "California",
        country: "United States",
        countryCode: "US",
        latitude: 37.38605,
        longitude: -122.08385,
        timezone: "America/Los_Angeles",
      },
    ];
    mocks.searchLocations.mockResolvedValueOnce(places);
    mocks.searchAddresses.mockResolvedValueOnce([address]);

    const response = await GET(request("1600 Amphitheatre Parkway"));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      results: [...places, address],
    });
    expect(mocks.searchAddresses).toHaveBeenCalledWith(
      "1600 Amphitheatre Parkway",
    );
  });

  it("still answers with addresses when place search fails", async () => {
    const address = {
      id: "W42",
      name: "Baker Street",
      admin1: "England",
      country: "GB",
      countryCode: "GB",
      latitude: 51.52,
      longitude: -0.158,
      timezone: "auto",
    };
    mocks.searchLocations.mockRejectedValueOnce(new WeatherError("upstream exploded"));
    mocks.searchAddresses.mockResolvedValueOnce([address]);

    const response = await GET(request("Baker Street"));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ results: [address] });
  });

  it("reports a failure when the address search fails and nothing matched", async () => {
    mocks.searchAddresses.mockRejectedValueOnce(new WeatherError("upstream exploded"));

    const response = await GET(request());

    expect(response.status).toBe(502);
    expect(mocks.searchLocations).toHaveBeenCalled();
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

describe("GET /api/locations deadlines", () => {
  function hanging<T>() {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>((settle) => {
      resolve = settle;
    });

    return { promise, resolve };
  }

  const place = {
    id: 5375480,
    name: "Mountain View",
    admin1: "California",
    country: "United States",
    countryCode: "US",
    latitude: 37.38605,
    longitude: -122.08385,
    timezone: "America/Los_Angeles",
  };
  const address = {
    id: "N2192620021",
    name: "1600 Amphitheatre Parkway",
    admin1: "Mountain View",
    country: "United States",
    countryCode: "US",
    latitude: 37.4217636,
    longitude: -122.084614,
    timezone: "auto",
  };

  it("answers with place results when the address lookup outlasts the deadline", async () => {
    vi.useFakeTimers();
    const addresses = hanging<unknown[]>();

    try {
      mocks.searchLocations.mockResolvedValueOnce([place]);
      mocks.searchAddresses.mockReturnValueOnce(addresses.promise);

      const pending = GET(request());
      await vi.advanceTimersByTimeAsync(3_000);
      const response = await pending;

      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toEqual({ results: [place] });
    } finally {
      addresses.resolve([]);
      vi.useRealTimers();
    }
  });

  it("answers with address results when the place lookup outlasts the deadline", async () => {
    vi.useFakeTimers();
    const places = hanging<unknown[]>();

    try {
      mocks.searchLocations.mockReturnValueOnce(places.promise);
      mocks.searchAddresses.mockResolvedValueOnce([address]);

      const pending = GET(request());
      await vi.advanceTimersByTimeAsync(3_000);
      const response = await pending;

      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toEqual({ results: [address] });
    } finally {
      places.resolve([]);
      vi.useRealTimers();
    }
  });

  it("reports an unavailable search when no provider answers in time", async () => {
    vi.useFakeTimers();
    const places = hanging<unknown[]>();
    const addresses = hanging<unknown[]>();

    try {
      mocks.searchLocations.mockReturnValueOnce(places.promise);
      mocks.searchAddresses.mockReturnValueOnce(addresses.promise);

      const pending = GET(request());
      await vi.advanceTimersByTimeAsync(3_000);
      const response = await pending;

      expect(response.status).toBe(502);
      await expect(response.json()).resolves.toEqual({
        error: "Location search is temporarily unavailable.",
      });
    } finally {
      places.resolve([]);
      addresses.resolve([]);
      vi.useRealTimers();
    }
  });

  it("does not report no matches while a provider is still looking", async () => {
    vi.useFakeTimers();
    const addresses = hanging<unknown[]>();

    try {
      mocks.searchLocations.mockResolvedValueOnce([]);
      mocks.searchAddresses.mockReturnValueOnce(addresses.promise);

      const pending = GET(request());
      await vi.advanceTimersByTimeAsync(3_000);
      const response = await pending;

      expect(response.status).toBe(502);
    } finally {
      addresses.resolve([]);
      vi.useRealTimers();
    }
  });
});
