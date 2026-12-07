import "server-only";

import { WeatherError } from "./errors";

type FetchJsonOptions = {
  /** Seconds Next may reuse this upstream response for. */
  revalidate: number;
  timeoutMs: number;
  /** How the service is named in the message the UI shows. */
  service: string;
  headers?: Record<string, string>;
};

/**
 * One request shape for every upstream service: JSON in, WeatherError out, a
 * bounded wait, and an explicit revalidation window.
 */
export async function fetchJson(
  url: string,
  { revalidate, timeoutMs, service, headers }: FetchJsonOptions,
): Promise<unknown> {
  let response: Response;

  try {
    response = await fetch(url, {
      headers: { Accept: "application/json", ...headers },
      signal: AbortSignal.timeout(timeoutMs),
      next: { revalidate },
    });
  } catch {
    throw new WeatherError(`${service} could not be reached.`);
  }

  if (!response.ok) {
    throw new WeatherError(`${service} returned an error.`);
  }

  try {
    return (await response.json()) as unknown;
  } catch {
    throw new WeatherError(`${service} returned invalid data.`);
  }
}
