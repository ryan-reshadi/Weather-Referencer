import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSessionFromRequest: vi.fn(),
  consumeQuota: vi.fn(),
  refundQuota: vi.fn(),
}));

vi.mock("@/lib/session", () => ({
  getSessionFromRequest: mocks.getSessionFromRequest,
}));

vi.mock("@/lib/rate-limit", () => ({
  consumeQuota: mocks.consumeQuota,
  refundQuota: mocks.refundQuota,
  VISION_RULE: { max: 20, windowSeconds: 86_400 },
  GLOBAL_VISION_RULE: {
    key: "vision:global",
    max: 400,
    windowSeconds: 86_400,
  },
}));

import {
  createAnalyzeHandler,
  FAILURE_RESPONSES,
  IMAGE_MAX_CHARS,
  IMAGE_TOO_LARGE,
  INVALID_IMAGE,
  MAX_BODY_BYTES,
} from "./analyze-route";
import type {
  GarmentDraft,
  GarmentImage,
  GarmentResult,
} from "@/lib/vision/garment";

const draft: GarmentDraft = {
  name: "Olive rain shell",
  type: "rain-shell",
  color: null,
  formality: null,
  descriptors: ["waterproof", "windproof"],
  description: "Packable shell with taped seams.",
};

/** A 1x1 PNG header, then filler. Enough for the signature check. */
const PNG = "iVBORw0KGgo=";

const QUOTA_ARGS = {
  key: "vision:user-1",
  rule: { max: 20, windowSeconds: 86_400 },
  globalRule: { key: "vision:global", max: 400, windowSeconds: 86_400 },
};

/** The fake provider: no test in this file can reach the network. */
function handler(
  result: GarmentResult | (() => Promise<GarmentResult>) = { ok: true, draft },
) {
  const seen: GarmentImage[] = [];
  const analyze = vi.fn(async (image: GarmentImage): Promise<GarmentResult> => {
    seen.push(image);
    return typeof result === "function" ? result() : result;
  });

  return { analyze, seen, ...createAnalyzeHandler(analyze) };
}

function body(overrides: Record<string, unknown> = {}) {
  return { image: PNG, mimeType: "image/png", ...overrides };
}

function request(payload: unknown = body()) {
  return new Request("http://localhost/api/wardrobe/analyze", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: typeof payload === "string" ? payload : JSON.stringify(payload),
  });
}

/** A declared oversized body: the JSON reader must never be reached. */
function oversizedRequest() {
  const json = vi.fn(async () => {
    throw new Error("the body must not be read");
  });

  const request = {
    headers: new Headers({
      "content-length": String(MAX_BODY_BYTES + 1),
    }),
    json,
  } as unknown as Request;

  return { request, json };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getSessionFromRequest.mockResolvedValue({ user: { id: "user-1" } });
  mocks.consumeQuota.mockResolvedValue({
    allowed: true,
    retryAfterSeconds: null,
  });
});

describe("POST /api/wardrobe/analyze", () => {
  it("rejects an unsigned request before reading the photo", async () => {
    mocks.getSessionFromRequest.mockResolvedValueOnce(null);
    const { POST, analyze } = handler();

    const response = await POST(request());

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({ error: "Unauthorized" });
    expect(analyze).not.toHaveBeenCalled();
    expect(mocks.consumeQuota).not.toHaveBeenCalled();
  });

  it("returns a draft the form can apply without caching it", async () => {
    const { POST, analyze, seen } = handler();

    const response = await POST(request());

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    await expect(response.json()).resolves.toEqual({ draft });
    expect(analyze).toHaveBeenCalledTimes(1);
    expect(seen).toEqual([{ image: PNG, mimeType: "image/png" }]);
    expect(mocks.consumeQuota).toHaveBeenCalledWith(QUOTA_ARGS);
  });

  it("accepts a data URL prefix", async () => {
    const { POST, analyze } = handler();

    await POST(request(body({ image: `data:image/png;base64,${PNG}` })));

    expect(analyze).toHaveBeenCalledWith({
      image: PNG,
      mimeType: "image/png",
    });
  });

  it("rejects a body that is not JSON", async () => {
    const { POST, analyze } = handler();

    const response = await POST(request("not json at all"));

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ error: INVALID_IMAGE });
    expect(analyze).not.toHaveBeenCalled();
  });

  it.each([
    ["a missing image", body({ image: undefined })],
    ["an empty image", body({ image: "" })],
    ["a non-text image", body({ image: 1234 })],
    ["a missing mime type", body({ mimeType: undefined })],
    ["an unsupported mime type", body({ mimeType: "image/gif" })],
    ["a payload that is not base64", body({ image: "not base64!!" })],
    ["a payload that is not an image", body({ image: "aGVsbG8=" })],
    ["a mime that does not match the bytes", body({ mimeType: "image/jpeg" })],
    ["no body at all", null],
  ])("rejects %s without reading anything", async (_case, payload) => {
    const { POST, analyze } = handler();

    const response = await POST(request(payload));

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ error: INVALID_IMAGE });
    expect(analyze).not.toHaveBeenCalled();
    expect(mocks.consumeQuota).not.toHaveBeenCalled();
  });

  it("rejects a photo past the size cap", async () => {
    const { POST, analyze } = handler();

    const response = await POST(
      request(body({ image: "a".repeat(IMAGE_MAX_CHARS + 1) })),
    );

    expect(response.status).toBe(413);
    await expect(response.json()).resolves.toEqual({ error: IMAGE_TOO_LARGE });
    expect(analyze).not.toHaveBeenCalled();
    expect(mocks.consumeQuota).not.toHaveBeenCalled();
  });

  it("refuses an oversized declared body before parsing it", async () => {
    const { POST, analyze } = handler();
    const { request: oversized, json } = oversizedRequest();

    const response = await POST(oversized);

    expect(response.status).toBe(413);
    await expect(response.json()).resolves.toEqual({ error: IMAGE_TOO_LARGE });
    expect(json).not.toHaveBeenCalled();
    expect(analyze).not.toHaveBeenCalled();
    expect(mocks.consumeQuota).not.toHaveBeenCalled();
  });

  it("stops a reader past the daily quota without calling the provider", async () => {
    mocks.consumeQuota.mockResolvedValueOnce({
      allowed: false,
      scope: "user",
      retryAfterSeconds: 3_600,
    });
    const { POST, analyze } = handler();

    const response = await POST(request());

    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("3600");
    await expect(response.json()).resolves.toEqual({
      error: FAILURE_RESPONSES["rate-limited"].error,
    });
    expect(mocks.consumeQuota).toHaveBeenCalledWith(QUOTA_ARGS);
    expect(analyze).not.toHaveBeenCalled();
  });

  it("names the shared breaker when that is what stopped the request", async () => {
    mocks.consumeQuota.mockResolvedValueOnce({
      allowed: false,
      scope: "global",
      retryAfterSeconds: 1_200,
    });
    const { POST, analyze } = handler();

    const response = await POST(request());

    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("1200");
    await expect(response.json()).resolves.toEqual({
      error:
        "Photo reading is at capacity right now. Add this piece by hand, or try again later.",
    });
    expect(analyze).not.toHaveBeenCalled();
  });

  it("gives the quota back when the provider is not configured", async () => {
    const { POST } = handler({ ok: false, failure: "not-configured" });

    const response = await POST(request());

    expect(response.status).toBe(503);
    expect(mocks.refundQuota).toHaveBeenCalledTimes(1);
    expect(mocks.refundQuota).toHaveBeenCalledWith(QUOTA_ARGS);
  });

  it.each(Object.entries(FAILURE_RESPONSES))(
    "explains a %s failure in words meant for the form",
    async (failure, expected) => {
      const { POST } = handler({
        ok: false,
        failure: failure as keyof typeof FAILURE_RESPONSES,
      });

      const response = await POST(request());

      expect(response.status).toBe(expected.status);
      await expect(response.json()).resolves.toEqual({ error: expected.error });
      expect(expected.error.length).toBeGreaterThan(20);
      expect(expected.error).not.toMatch(/gemini|api key|429|500/i);
    },
  );

  it("reports a provider that throws as a provider failure", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const { POST } = handler(async () => {
      throw new Error("boom");
    });

    try {
      const response = await POST(request());

      expect(response.status).toBe(502);
      await expect(response.json()).resolves.toEqual({
        error: FAILURE_RESPONSES["provider-error"].error,
      });
      expect(consoleError).toHaveBeenCalled();
    } finally {
      consoleError.mockRestore();
    }
  });
});

describe("/api/wardrobe/analyze unsupported methods", () => {
  it("answers every other method with a JSON 405", () => {
    const { GET, PUT, PATCH, DELETE } = handler();

    for (const method of [GET, PUT, PATCH, DELETE]) {
      const response = method();

      expect(response.status).toBe(405);
      expect(response.headers.get("Allow")).toBe("POST");
    }
    expect(mocks.getSessionFromRequest).not.toHaveBeenCalled();
  });
});
