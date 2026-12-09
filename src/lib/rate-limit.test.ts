import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  execute: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ db: { execute: mocks.execute } }));

import {
  consumeQuota,
  consumeRateLimit,
  createRateLimitStorage,
  GLOBAL_LOCATION_RULE,
  GLOBAL_VISION_RULE,
  LOCATION_RULE,
  pruneExpiredLimits,
  refundQuota,
  releaseRateLimit,
  VISION_RULE,
} from "./rate-limit";

function row(count: number, secondsFromNow = 60) {
  return {
    count,
    reset_at: new Date(Date.now() + secondsFromNow * 1_000).toISOString(),
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  // Keep the occasional prune from firing in tests that count queries.
  vi.spyOn(Math, "random").mockReturnValue(0.5);
  mocks.execute.mockResolvedValue({ rows: [row(1)] });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("consumeRateLimit", () => {
  it("allows a request inside the limit and reports no wait", async () => {
    const decision = await consumeRateLimit({
      key: "vision:user-1",
      max: 20,
      windowSeconds: 86_400,
    });

    expect(decision).toEqual({ allowed: true, retryAfterSeconds: null });
    expect(mocks.execute).toHaveBeenCalledTimes(1);
  });

  it("denies a request past the limit with a wait in seconds", async () => {
    mocks.execute.mockResolvedValueOnce({ rows: [row(21, 3_599)] });

    const decision = await consumeRateLimit({
      key: "vision:user-2",
      max: 20,
      windowSeconds: 86_400,
    });

    expect(decision.allowed).toBe(false);
    expect(decision.retryAfterSeconds).toBeGreaterThan(3_500);
    expect(decision.retryAfterSeconds).toBeLessThanOrEqual(3_600);
  });

  it("treats a malformed reset time as a full window", async () => {
    mocks.execute.mockResolvedValueOnce({
      rows: [{ count: 21, reset_at: "not a date" }],
    });

    const decision = await consumeRateLimit({
      key: "vision:user-3",
      max: 20,
      windowSeconds: 86_400,
    });

    expect(decision).toEqual({ allowed: false, retryAfterSeconds: 86_400 });
  });

  it("falls back to memory when the table is missing and keeps counting", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    mocks.execute.mockRejectedValue(new Error("relation does not exist"));

    try {
      const first = await consumeRateLimit({
        key: "locations:fallback-user",
        max: 1,
        windowSeconds: 3_600,
      });
      const second = await consumeRateLimit({
        key: "locations:fallback-user",
        max: 1,
        windowSeconds: 3_600,
      });

      expect(first.allowed).toBe(true);
      expect(second.allowed).toBe(false);
      expect(second.retryAfterSeconds).toBeGreaterThan(3_500);
      expect(consoleError).toHaveBeenCalledTimes(1);
    } finally {
      consoleError.mockRestore();
    }
  });

  it("recovers to the shared table when it comes back", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);

    try {
      mocks.execute.mockRejectedValueOnce(new Error("connection reset"));

      await consumeRateLimit({
        key: "vision:recovering",
        max: 5,
        windowSeconds: 86_400,
      });

      mocks.execute.mockResolvedValueOnce({ rows: [row(2)] });

      await expect(
        consumeRateLimit({
          key: "vision:recovering",
          max: 5,
          windowSeconds: 86_400,
        }),
      ).resolves.toEqual({ allowed: true, retryAfterSeconds: null });
      expect(mocks.execute).toHaveBeenCalledTimes(2);
    } finally {
      consoleError.mockRestore();
    }
  });

  it("treats a response with no counter row as a storage failure", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    mocks.execute.mockResolvedValue({ rows: [] });

    try {
      const decision = await consumeRateLimit({
        key: "vision:empty-rows",
        max: 1,
        windowSeconds: 86_400,
      });

      // The fallback keeps the app answering instead of failing the request.
      expect(decision).toEqual({ allowed: true, retryAfterSeconds: null });
      expect(mocks.execute).toHaveBeenCalledTimes(1);
    } finally {
      consoleError.mockRestore();
    }
  });
});

describe("createRateLimitStorage", () => {
  it("maps Better Auth's rule onto the shared counter", async () => {
    mocks.execute.mockResolvedValueOnce({ rows: [row(4)] });

    const storage = createRateLimitStorage();

    await expect(
      storage.consume("203.0.113.1|/sign-in/email", { window: 10, max: 3 }),
    ).resolves.toEqual({ allowed: false, retryAfter: 60 });
  });

  it("lets a request under the auth limit through", async () => {
    mocks.execute.mockResolvedValueOnce({ rows: [row(1)] });

    const storage = createRateLimitStorage();

    await expect(
      storage.consume("203.0.113.2|/sign-in/email", { window: 10, max: 3 }),
    ).resolves.toEqual({ allowed: true, retryAfter: null });
  });
});

describe("quota policy", () => {
  it("caps photo reads per day and searches per hour", () => {
    expect(VISION_RULE).toEqual({ max: 20, windowSeconds: 86_400 });
    expect(LOCATION_RULE).toEqual({ max: 120, windowSeconds: 3_600 });
  });

  it("keeps an app-wide breaker well above the per-user caps", () => {
    expect(GLOBAL_VISION_RULE).toEqual({
      key: "vision:global",
      max: 400,
      windowSeconds: 86_400,
    });
    expect(GLOBAL_LOCATION_RULE).toEqual({
      key: "locations:global",
      max: 2_000,
      windowSeconds: 3_600,
    });
  });
});

describe("consumeQuota", () => {
  const rule = { max: 20, windowSeconds: 86_400 };

  it("returns a personal denial without touching the shared breaker", async () => {
    mocks.execute.mockResolvedValueOnce({ rows: [row(21)] });

    const outcome = await consumeQuota({
      key: "vision:user-1",
      rule,
      globalRule: GLOBAL_VISION_RULE,
    });

    expect(outcome).toEqual({
      allowed: false,
      scope: "user",
      retryAfterSeconds: expect.any(Number),
    });
    // One statement only: the global counter was never charged.
    expect(mocks.execute).toHaveBeenCalledTimes(1);
  });

  it("refunds the personal token when the shared breaker says no", async () => {
    mocks.execute
      .mockResolvedValueOnce({ rows: [row(1)] })
      .mockResolvedValueOnce({ rows: [row(401)] })
      .mockResolvedValueOnce({ rows: [] });

    const outcome = await consumeQuota({
      key: "vision:user-1",
      rule,
      globalRule: GLOBAL_VISION_RULE,
    });

    expect(outcome.allowed).toBe(false);
    if (outcome.allowed) throw new Error("expected a denial");
    expect(outcome.scope).toBe("global");
    // Personal count, global count, then the refund.
    expect(mocks.execute).toHaveBeenCalledTimes(3);
  });

  it("allows a request inside both caps", async () => {
    mocks.execute.mockResolvedValue({ rows: [row(1)] });

    await expect(
      consumeQuota({
        key: "vision:user-1",
        rule,
        globalRule: GLOBAL_VISION_RULE,
      }),
    ).resolves.toEqual({ allowed: true, retryAfterSeconds: null });
    expect(mocks.execute).toHaveBeenCalledTimes(2);
  });

  it("refunds both counters for a deployment fault", async () => {
    await refundQuota({
      key: "vision:user-1",
      rule,
      globalRule: GLOBAL_VISION_RULE,
    });

    expect(mocks.execute).toHaveBeenCalledTimes(2);
  });
});

describe("housekeeping", () => {
  it("prunes rows whose window ended days ago", async () => {
    await pruneExpiredLimits();

    expect(mocks.execute).toHaveBeenCalledTimes(1);
  });

  it("ignores a failed prune", async () => {
    mocks.execute.mockRejectedValueOnce(new Error("db down"));

    await expect(pruneExpiredLimits()).resolves.toBeUndefined();
  });

  it("prunes on a small fraction of counted calls", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0);

    await consumeRateLimit({
      key: "vision:pruning",
      max: 5,
      windowSeconds: 86_400,
    });

    // The upsert, then the delete.
    expect(mocks.execute).toHaveBeenCalledTimes(2);
  });

  it("gives a counted use back", async () => {
    await releaseRateLimit({
      key: "vision:user-1",
      max: 20,
      windowSeconds: 86_400,
    });

    expect(mocks.execute).toHaveBeenCalledTimes(1);
  });

  it("ignores a failed refund", async () => {
    mocks.execute.mockRejectedValueOnce(new Error("db down"));

    await expect(
      releaseRateLimit({
        key: "vision:user-1",
        max: 20,
        windowSeconds: 86_400,
      }),
    ).resolves.toBeUndefined();
  });
});
