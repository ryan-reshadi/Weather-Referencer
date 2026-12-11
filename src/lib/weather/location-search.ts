import type { Location } from "./types";

/** Shared by the search field and the endpoint that serves it. */
export const LOCATION_QUERY_MIN = 2;
export const LOCATION_QUERY_MAX = 80;

export type LocationSearchOutcome =
  | { status: "results"; results: Location[] }
  | { status: "expired" }
  /** A cap stopped the search: the account's own, or the app-wide breaker. */
  | { status: "limited"; message: string }
  | { status: "error" };

/** Shown when the endpoint refuses a search without naming the reason. */
export const SEARCH_LIMITED = "Too many location searches. Try again later.";

/** The endpoint's own sentence, when it sent one. */
function readError(payload: unknown) {
  const error = (payload as { error?: unknown } | null | undefined)?.error;

  return typeof error === "string" && error.trim() ? error : null;
}

/**
 * The search endpoint answers 401 when the session has expired, so the status
 * has to be read before the body: an expired session is not "unavailable".
 *
 * A 429 is a refusal, not an outage: the endpoint says which cap stopped the
 * search, so that sentence is carried through instead of a vague failure.
 */
export function readLocationSearchResponse(
  status: number,
  payload: unknown,
): LocationSearchOutcome {
  if (status === 401) {
    return { status: "expired" };
  }

  if (status === 429) {
    return { status: "limited", message: readError(payload) ?? SEARCH_LIMITED };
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
