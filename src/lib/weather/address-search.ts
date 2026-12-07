import "server-only";

import { WeatherError } from "./errors";
import { parseAddresses } from "./parse";
import type { Location } from "./types";

/** Search waits on both providers, so the address lookup gets a shorter leash. */
const ADDRESS_URL = "https://photon.komoot.io/api/";
const REQUEST_TIMEOUT_MS = 3_000;
const USER_AGENT =
  "WeatherReferencer/1.0 (+https://weather-referencer.vercel.app)";

/**
 * Street addresses are not part of the Open-Meteo place index, so they come
 * from Photon, which is built for search-as-you-type and needs no key.
 */
export async function searchAddresses(query: string): Promise<Location[]> {
  const trimmed = query.trim();

  if (trimmed.length < 2) {
    return [];
  }

  const params = new URLSearchParams({
    q: trimmed,
    limit: "5",
    lang: "en",
  });

  let response: Response;

  try {
    response = await fetch(`${ADDRESS_URL}?${params}`, {
      headers: {
        Accept: "application/json",
        "User-Agent": USER_AGENT,
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      next: { revalidate: 86_400 },
    });
  } catch {
    throw new WeatherError("The location service could not be reached.");
  }

  if (!response.ok) {
    throw new WeatherError("The location service returned an error.");
  }

  let payload: unknown;

  try {
    payload = await response.json();
  } catch {
    throw new WeatherError("The location service returned invalid data.");
  }

  return parseAddresses(payload);
}
