import "server-only";

import { sql } from "drizzle-orm";

/** How many photos one account may send to the vision provider per day. */
export const VISION_READS_PER_DAY = 20;

/** How many location searches one account may run per hour. */
export const LOCATION_SEARCHES_PER_HOUR = 120;

/**
 * App-wide ceilings. Per-user caps alone do not bound spend, because sign-up
 * is free and an attacker can mint accounts. These are the circuit breakers
 * that keep one farming run from draining the owner's provider quota; when they
 * trip, the feature degrades for everyone instead of the key running dry.
 */
export const GLOBAL_VISION_READS_PER_DAY = 400;
export const GLOBAL_LOCATION_SEARCHES_PER_HOUR = 2_000;

const DAY_SECONDS = 24 * 60 * 60;
const HOUR_SECONDS = 60 * 60;

/** Rows older than this are deleted on a small fraction of calls. */
const RETENTION_SECONDS = 2 * 24 * 60 * 60;
const PRUNE_CHANCE = 0.01;

export const VISION_RULE = {
  max: VISION_READS_PER_DAY,
  windowSeconds: DAY_SECONDS,
} as const;

export const LOCATION_RULE = {
  max: LOCATION_SEARCHES_PER_HOUR,
  windowSeconds: HOUR_SECONDS,
} as const;

export const GLOBAL_VISION_RULE = {
  key: "vision:global",
  max: GLOBAL_VISION_READS_PER_DAY,
  windowSeconds: DAY_SECONDS,
} as const;

export const GLOBAL_LOCATION_RULE = {
  key: "locations:global",
  max: GLOBAL_LOCATION_SEARCHES_PER_HOUR,
  windowSeconds: HOUR_SECONDS,
} as const;

export type RateLimitRule = {
  key: string;
  max: number;
  windowSeconds: number;
};

export type RateLimitDecision = {
  allowed: boolean;
  retryAfterSeconds: number | null;
};

type Bucket = { count: number; resetAt: number };

/**
 * Per-instance fallback. It is weaker than the shared table, so it only runs
 * when the database is unreachable or the migration has not landed yet. That
 * keeps the app working instead of failing closed on a deploy-order mistake.
 */
const fallbackBuckets = new Map<string, Bucket>();
const FALLBACK_MAX_KEYS = 5_000;
let reportedStorageFailure = false;

function decideInMemory(rule: RateLimitRule, now = Date.now()): RateLimitDecision {
  const existing = fallbackBuckets.get(rule.key);
  const bucket =
    existing && existing.resetAt > now
      ? existing
      : { count: 0, resetAt: now + rule.windowSeconds * 1_000 };

  bucket.count += 1;
  fallbackBuckets.set(rule.key, bucket);

  if (fallbackBuckets.size > FALLBACK_MAX_KEYS) {
    for (const [key, entry] of fallbackBuckets) {
      if (entry.resetAt <= now) fallbackBuckets.delete(key);
    }
  }

  return bucket.count <= rule.max
    ? { allowed: true, retryAfterSeconds: null }
    : {
        allowed: false,
        retryAfterSeconds: Math.max(
          1,
          Math.ceil((bucket.resetAt - now) / 1_000),
        ),
      };
}

type CounterRow = { count: number; reset_at: string };

/**
 * Deletes counters whose window ended days ago. Better Auth's keys are per IP
 * and path, so without this the table would keep every address forever and
 * become an unbounded IP log. Best effort: a failed prune must not fail a
 * request.
 */
export async function pruneExpiredLimits() {
  try {
    const { db } = await import("@/lib/db");
    await db.execute(sql`
      delete from rate_limit
      where reset_at < now() - make_interval(secs => ${RETENTION_SECONDS})
    `);
  } catch {
    // Pruning is housekeeping; the counter itself already succeeded.
  }
}

/**
 * Gives a counted use back. Only used when the provider proved to be
 * unconfigured, which is a deployment fault rather than the user's mistake.
 */
export async function releaseRateLimit(rule: RateLimitRule): Promise<void> {
  try {
    const { db } = await import("@/lib/db");
    await db.execute(sql`
      update rate_limit
      set count = greatest(count - 1, 0)
      where key = ${rule.key} and reset_at > now()
    `);
  } catch {
    // A refund that cannot be written leaves the user one read poorer.
  }
}

/**
 * One statement, so two instances cannot both read 11 and both write 12.
 * The window resets inside the same upsert that increments it.
 */
async function consumeInDatabase(
  rule: RateLimitRule,
): Promise<RateLimitDecision> {
  const { db } = await import("@/lib/db");
  const result = await db.execute<CounterRow>(sql`
    insert into rate_limit (key, count, reset_at)
    values (${rule.key}, 1, now() + make_interval(secs => ${rule.windowSeconds}))
    on conflict (key) do update set
      count = case
        when rate_limit.reset_at <= now() then 1
        else rate_limit.count + 1
      end,
      reset_at = case
        when rate_limit.reset_at <= now() then excluded.reset_at
        else rate_limit.reset_at
      end
    returning count, reset_at
  `);

  const row = result.rows[0];

  if (!row) throw new Error("Rate limit upsert returned no row.");

  // Spread the cleanup across calls so no single request pays for it, and so a
  // quiet table never turns into a scan on every auth request.
  if (Math.random() < PRUNE_CHANCE) await pruneExpiredLimits();

  if (row.count <= rule.max) {
    return { allowed: true, retryAfterSeconds: null };
  }

  const resetAt = new Date(row.reset_at).getTime();

  return {
    allowed: false,
    retryAfterSeconds: Number.isFinite(resetAt)
      ? Math.max(1, Math.ceil((resetAt - Date.now()) / 1_000))
      : rule.windowSeconds,
  };
}

/** Counts one use of `rule.key` and says whether it is still inside the limit. */
export async function consumeRateLimit(
  rule: RateLimitRule,
): Promise<RateLimitDecision> {
  try {
    return await consumeInDatabase(rule);
  } catch {
    if (!reportedStorageFailure) {
      reportedStorageFailure = true;
      // The driver error can quote the statement and its parameters, and the
      // auth keys contain a visitor's address, so only the fact is logged.
      console.error(
        "Rate limit storage is unavailable; falling back to per-instance memory.",
      );
    }

    return decideInMemory(rule);
  }
}

export type QuotaOutcome =
  | { allowed: true; retryAfterSeconds: null }
  | {
      allowed: false;
      scope: "user" | "global";
      retryAfterSeconds: number | null;
    };

/**
 * The order matters: the user's own cap is checked first, so an account that
 * is already out of budget cannot keep spending the shared one. Only a request
 * that passed the personal cap touches the global counter, and if the breaker
 * then says no, the personal token is handed back because no work happened.
 */
export async function consumeQuota({
  key,
  rule,
  globalRule,
}: {
  key: string;
  rule: { max: number; windowSeconds: number };
  globalRule: RateLimitRule;
}): Promise<QuotaOutcome> {
  const user = await consumeRateLimit({ key, ...rule });

  if (!user.allowed) {
    return {
      allowed: false,
      scope: "user",
      retryAfterSeconds: user.retryAfterSeconds,
    };
  }

  const global = await consumeRateLimit(globalRule);

  if (global.allowed) {
    return { allowed: true, retryAfterSeconds: null };
  }

  await releaseRateLimit({ key, ...rule });

  return {
    allowed: false,
    scope: "global",
    retryAfterSeconds: global.retryAfterSeconds,
  };
}

/** Gives both counters back after a deployment fault the user did not cause. */
export async function refundQuota({
  key,
  rule,
  globalRule,
}: {
  key: string;
  rule: { max: number; windowSeconds: number };
  globalRule: RateLimitRule;
}): Promise<void> {
  await releaseRateLimit({ key, ...rule });
  await releaseRateLimit(globalRule);
}

/**
 * Storage Better Auth calls for its own limits (sign-in, sign-up and so on).
 * The key it passes is opaque and already namespaced by IP and path.
 */
export function createRateLimitStorage() {
  return {
    async consume(key: string, rule: { window: number; max: number }) {
      const decision = await consumeRateLimit({
        key: `auth:${key}`,
        max: rule.max,
        windowSeconds: rule.window,
      });

      return {
        allowed: decision.allowed,
        retryAfter: decision.retryAfterSeconds,
      };
    },
  };
}
