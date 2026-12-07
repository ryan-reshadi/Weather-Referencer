import { locationLabel } from "./location-label";
import type { Location } from "./types";

export const MAX_LOCATION_RESULTS = 6;

/**
 * Place names answer a general query, addresses answer an exact one. Places
 * lead, and an address that describes the same place (same label) is dropped.
 */
export function mergeLocations(
  places: Location[],
  addresses: Location[],
  limit = MAX_LOCATION_RESULTS,
): Location[] {
  const results = places.slice(0, limit);
  const seen = new Set(results.map(locationLabel));

  for (const address of addresses) {
    if (results.length >= limit) break;

    const label = locationLabel(address);

    if (seen.has(label)) continue;

    seen.add(label);
    results.push(address);
  }

  return results;
}
