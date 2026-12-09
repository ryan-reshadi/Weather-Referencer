import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSessionFromRequest: vi.fn(),
  searchLocations: vi.fn(),
  searchAddresses: vi.fn(),
  consumeQuota: vi.fn(),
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

vi.mock("@/lib/rate-limit", () => ({
  consumeQuota: mocks.consumeQuota,
  LOCATION_RULE: { max: 120, windowSeconds: 3_600 },
  GLOBAL_LOCATION_RULE: {
    key: "locations:global",
    max: 2_000,
    windowSeconds: 3_600,
  },
}));

import { DELETE, GET, PATCH, POST, PUT } from "./route";
import { WeatherError } from "@/lib/weather/errors";

function request(query = "Portland") {
  return new Request(
    `http://localhost/api/locations?q=${encodeURIComponent(query)}`,
  );
}

function searchRequest(search: string) {
  return new Request(`http://localhost/api/locations${search}`);
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getSessionFromRequest.mockResolvedValue({ user: { id: "user-1" } });
  mocks.searchLocations.mockResolvedValue([]);
  mocks.searchAddresses.mockResolvedValue([]);
  mocks.consumeQuota.mockResolvedValue({
    allowed: true,
    retryAfterSeconds: null,
  });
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

  it("stops a search past the hourly quota without calling upstream", async () => {
    mocks.consumeQuota.mockResolvedValueOnce({
      allowed: false,
      scope: "user",
      retryAfterSeconds: 1_800,
    });

    const response = await GET(request());

    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("1800");
    await expect(response.json()).resolves.toEqual({
      error: "Too many location searches. Try again later.",
    });
    expect(mocks.consumeQuota).toHaveBeenCalledWith({
      key: "locations:user-1",
      rule: { max: 120, windowSeconds: 3_600 },
      globalRule: {
        key: "locations:global",
        max: 2_000,
        windowSeconds: 3_600,
      },
    });
    expect(mocks.searchLocations).not.toHaveBeenCalled();
    expect(mocks.searchAddresses).not.toHaveBeenCalled();
  });

  it("names the shared breaker when that is what stopped the search", async () => {
    mocks.consumeQuota.mockResolvedValueOnce({
      allowed: false,
      scope: "global",
      retryAfterSeconds: 900,
    });

    const response = await GET(request());

    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("900");
    await expect(response.json()).resolves.toEqual({
      error: "Location search is at capacity right now. Try again soon.",
    });
    expect(mocks.searchLocations).not.toHaveBeenCalled();
  });

  it("does not charge the quota for an invalid search", async () => {
    await GET(request("P"));

    expect(mocks.consumeQuota).not.toHaveBeenCalled();
  });

  it("rejects a query that is too short without searching", async () => {
    const response = await GET(request("P"));

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      error: "Invalid location search.",
    });
    expect(mocks.searchLocations).not.toHaveBeenCalled();
    expect(mocks.searchAddresses).not.toHaveBeenCalled();
  });

  it("accepts a query at the shared length limit", async () => {
    const query = "a".repeat(80);

    const response = await GET(request(query));

    expect(response.status).toBe(200);
    expect(mocks.searchLocations).toHaveBeenCalledWith(query);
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
  it("rejects the request instead of searching", async () => {
    const response = await GET(searchRequest(""));

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      error: "Invalid location search.",
    });
    expect(mocks.searchLocations).not.toHaveBeenCalled();
  });
});

describe("GET /api/locations unsupported methods", () => {
  it.each([POST, PUT, PATCH, DELETE])(
    "answers an unsupported method with a JSON 405",
    async (handler) => {
      const response = handler();

      expect(response.status).toBe(405);
      expect(response.headers.get("Allow")).toBe("GET");
      await expect(response.json()).resolves.toEqual({
        error: "Method not allowed.",
      });
      expect(mocks.getSessionFromRequest).not.toHaveBeenCalled();
      expect(mocks.searchLocations).not.toHaveBeenCalled();
    },
  );
});

describe("GET /api/locations invalid searches", () => {
  it.each([
    ["an empty query", "?q="],
    ["a whitespace query", "?q=%20%20"],
    ["an oversized query", `?q=${"a".repeat(81)}`],
    ["a coordinate pair", "?q=Portland&lat=45.5&lon=-122.6"],
    ["a non-numeric latitude", "?q=Portland&lat=north"],
    ["an out-of-range latitude", "?q=Portland&lat=91"],
    ["an out-of-range longitude", "?q=Portland&lon=-181"],
    ["an unsupported search parameter", "?q=Portland&mode=address"],
  ])("rejects %s without calling upstream", async (_case, search) => {
    const response = await GET(searchRequest(search));

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      error: "Invalid location search.",
    });
    expect(mocks.searchLocations).not.toHaveBeenCalled();
    expect(mocks.searchAddresses).not.toHaveBeenCalled();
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
  };
  const address = {
    id: "N2192620021",
    name: "1600 Amphitheatre Parkway",
    admin1: "Mountain View",
    country: "United States",
    countryCode: "US",
    latitude: 37.4217636,
    longitude: -122.084614,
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
