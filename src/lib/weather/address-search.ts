import "server-only";

import { fetchJson } from "./fetch-json";
import { parseAddresses } from "./parse";
import type { Location } from "./types";

/** Search waits on both providers, so the address lookup gets a shorter leash. */
const ADDRESS_URL = "https://photon.komoot.io/api/";
const REQUEST_TIMEOUT_MS = 3_000;
const USER_AGENT =
  "WeatherReferencer/1.0 (+https://weather-referencer.vercel.app)";
const SERVICE = "The location service";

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

  const payload = await fetchJson(`${ADDRESS_URL}?${params}`, {
    revalidate: 86_400,
    timeoutMs: REQUEST_TIMEOUT_MS,
    service: SERVICE,
    headers: { "User-Agent": USER_AGENT },
  });
  return parseAddresses(payload);
}
