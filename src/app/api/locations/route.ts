import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionFromRequest } from "@/lib/session";
import { searchAddresses } from "@/lib/weather/address-search";
import { WeatherError } from "@/lib/weather/errors";
import { mergeLocations } from "@/lib/weather/location-merge";
import {
  LOCATION_QUERY_MAX,
  LOCATION_QUERY_MIN,
} from "@/lib/weather/location-search";
import { searchLocations } from "@/lib/weather/open-meteo";

const querySchema = z
  .string()
  .trim()
  .min(LOCATION_QUERY_MIN)
  .max(LOCATION_QUERY_MAX);
const INVALID_SEARCH = "Invalid location search.";

/** This endpoint has one search mode: a free-text query. */
function hasOnlyQueryParameter(params: URLSearchParams) {
  for (const key of params.keys()) {
    if (key !== "q") return false;
  }

  return true;
}

/** The longest a search may take before it answers with what it already has. */
const SEARCH_DEADLINE_MS = 3_000;

type SearchOutcome<T> = {
  settled: boolean;
  value?: T;
  error?: unknown;
};

/** Watches a provider without letting its rejection escape. */
function observe<T>(promise: Promise<T>) {
  const outcome: SearchOutcome<T> = { settled: false };
  const tracking = promise.then(
    (value) => {
      outcome.settled = true;
      outcome.value = value;
    },
    (error) => {
      outcome.settled = true;
      outcome.error = error;
    },
  );

  return { outcome, tracking };
}

function startDeadline(ms: number) {
  let timer!: ReturnType<typeof setTimeout>;
  const expired = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, ms);
  });

  return { expired, cancel: () => clearTimeout(timer) };
}

/** The search endpoint is read-only; answer every other method in kind. */
function methodNotAllowed(): Response {
  return NextResponse.json(
    { error: "Method not allowed." },
    { status: 405, headers: { Allow: "GET" } },
  );
}

export const POST = methodNotAllowed;
export const PUT = methodNotAllowed;
export const PATCH = methodNotAllowed;
export const DELETE = methodNotAllowed;

export async function GET(request: Request) {
  const session = await getSessionFromRequest(request);

  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const params = new URL(request.url).searchParams;
  const parsed = querySchema.safeParse(params.get("q") ?? "");

  if (!parsed.success || !hasOnlyQueryParameter(params)) {
    return NextResponse.json({ error: INVALID_SEARCH }, { status: 400 });
  }

  try {
    const places = observe(searchLocations(parsed.data));
    const addresses = observe(searchAddresses(parsed.data));
    const deadline = startDeadline(SEARCH_DEADLINE_MS);

    try {
      await Promise.race([
        Promise.all([places.tracking, addresses.tracking]),
        deadline.expired,
      ]);
    } finally {
      deadline.cancel();
    }

    const results = mergeLocations(
      places.outcome.value ?? [],
      addresses.outcome.value ?? [],
    );

    if (!results.length) {
      const failure =
        (places.outcome.settled && places.outcome.error) ||
        (addresses.outcome.settled && addresses.outcome.error) ||
        null;

      if (failure) throw failure;

      if (!places.outcome.settled || !addresses.outcome.settled) {
        throw new WeatherError("Location search did not finish in time.");
      }
    }

    return NextResponse.json(
      { results },
      {
        headers: {
          "Cache-Control": "private, max-age=3600",
        },
      },
    );
  } catch (error) {
    if (error instanceof WeatherError) {
      return NextResponse.json(
        { error: "Location search is temporarily unavailable." },
        { status: 502 },
      );
    }

    console.error("Location search failed", error);
    return NextResponse.json(
      { error: "Location search is temporarily unavailable." },
      { status: 500 },
    );
  }
}
