import { NextResponse } from "next/server";
import { z } from "zod";
import { methodNotAllowed } from "@/lib/http/method-not-allowed";
import {
  consumeQuota,
  GLOBAL_LOCATION_RULE,
  LOCATION_RULE,
} from "@/lib/rate-limit";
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
function readOnly() {
  return methodNotAllowed("GET");
}

export const POST = readOnly;
export const PUT = readOnly;
export const PATCH = readOnly;
export const DELETE = readOnly;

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

  // Every distinct query costs two upstream calls, and those quotas are shared
  // by the whole app, so one account cannot be allowed to drain them. The
  // helper checks the personal cap before the shared breaker.
  const quota = await consumeQuota({
    key: `locations:${session.user.id}`,
    rule: LOCATION_RULE,
    globalRule: GLOBAL_LOCATION_RULE,
  });

  if (!quota.allowed) {
    return NextResponse.json(
      {
        error:
          quota.scope === "global"
            ? "Location search is at capacity right now. Try again soon."
            : "Too many location searches. Try again later.",
      },
      {
        status: 429,
        headers: quota.retryAfterSeconds
          ? { "Retry-After": String(quota.retryAfterSeconds) }
          : undefined,
      },
    );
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
