import type { Location } from "./types";

/** Shared by the search field and the endpoint that serves it. */
export const LOCATION_QUERY_MIN = 2;
export const LOCATION_QUERY_MAX = 80;

export type LocationSearchOutcome =
  | { status: "results"; results: Location[] }
  | { status: "expired" }
  | { status: "error" };

/**
 * The search endpoint answers 401 when the session has expired, so the status
 * has to be read before the body: an expired session is not "unavailable".
 */
export function readLocationSearchResponse(
  status: number,
  payload: unknown,
): LocationSearchOutcome {
  if (status === 401) {
    return { status: "expired" };
  }

  if (status < 200 || status >= 300) {
    return { status: "error" };
  }

  const results = (payload as { results?: unknown } | null | undefined)?.results;

  return {
    status: "results",
    results: Array.isArray(results) ? (results as Location[]) : [],
  };
}
