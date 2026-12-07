import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { searchAddresses } from "./address-search";
import { WeatherError } from "./errors";

const fetchMock = vi.fn();

const photonPayload = {
  type: "FeatureCollection",
  features: [
    {
      type: "Feature",
      properties: {
        osm_type: "N",
        osm_id: 2192620021,
        housenumber: "1600",
        street: "Amphitheatre Parkway",
        name: "Googleplex",
        city: "Mountain View",
        state: "California",
        country: "United States",
        countrycode: "US",
      },
      geometry: { type: "Point", coordinates: [-122.084614, 37.4217636] },
    },
  ],
};

function jsonResponse(payload: unknown) {
  return new Response(JSON.stringify(payload), {
    status: 200,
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

describe("searchAddresses", () => {
  it("asks Photon for the typed address and maps the match", async () => {
    fetchMock.mockResolvedValue(jsonResponse(photonPayload));

    const locations = await searchAddresses("  1600 Amphitheatre Parkway  ");

    expect(locations).toEqual([
      {
        id: "N2192620021",
        name: "1600 Amphitheatre Parkway",
        admin1: "Mountain View",
        country: "United States",
        countryCode: "US",
        latitude: 37.4217636,
        longitude: -122.084614,
        timezone: "auto",
      },
    ]);

    const [url, init] = fetchMock.mock.calls[0] as [
      string,
      {
        headers: Record<string, string>;
        next: { revalidate: number };
        signal: AbortSignal;
      },
    ];
    const requestUrl = new URL(url);

    expect(requestUrl.origin).toBe("https://photon.komoot.io");
    expect(requestUrl.pathname).toBe("/api/");
    expect(requestUrl.searchParams.get("q")).toBe("1600 Amphitheatre Parkway");
    expect(requestUrl.searchParams.get("limit")).toBe("5");
    expect(requestUrl.searchParams.get("lang")).toBe("en");
    expect(init.headers).toMatchObject({
      Accept: "application/json",
      "User-Agent": expect.stringContaining("WeatherReferencer"),
    });
    expect(init.next).toEqual({ revalidate: 86_400 });
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("returns no results for short queries without calling the network", async () => {
    await expect(searchAddresses(" a ")).resolves.toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("maps a non-OK response to a location error", async () => {
    fetchMock.mockResolvedValue(new Response("busy", { status: 502 }));

    const error = await getError(searchAddresses("Baker Street"));

    expect(error).toBeInstanceOf(WeatherError);
    expect(error).toMatchObject({
      message: "The location service returned an error.",
    });
  });

  it("maps a network rejection to a location error", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));

    const error = await getError(searchAddresses("Baker Street"));

    expect(error).toBeInstanceOf(WeatherError);
    expect(error).toMatchObject({
      message: "The location service could not be reached.",
    });
  });

  it("maps unreadable JSON to a location error", async () => {
    fetchMock.mockResolvedValue(new Response("{", { status: 200 }));

    const error = await getError(searchAddresses("Baker Street"));

    expect(error).toBeInstanceOf(WeatherError);
    expect(error).toMatchObject({
      message: "The location service returned invalid data.",
    });
  });

  it("maps unexpected data to a location error", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ features: [{ properties: { name: "Nowhere" } }] }),
    );

    const error = await getError(searchAddresses("Baker Street"));

    expect(error).toBeInstanceOf(WeatherError);
    expect(error).toMatchObject({
      message: "The location service returned unexpected data.",
    });
  });
});
