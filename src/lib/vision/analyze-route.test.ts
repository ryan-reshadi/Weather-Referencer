import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSessionFromRequest: vi.fn(),
}));

vi.mock("@/lib/session", () => ({
  getSessionFromRequest: mocks.getSessionFromRequest,
}));

import {
  createAnalyzeHandler,
  FAILURE_RESPONSES,
  IMAGE_MAX_CHARS,
  IMAGE_TOO_LARGE,
  INVALID_IMAGE,
} from "./analyze-route";
import type {
  GarmentDraft,
  GarmentImage,
  GarmentResult,
} from "@/lib/vision/garment";

const draft: GarmentDraft = {
  name: "Olive rain shell",
  type: "rain-shell",
  descriptors: ["waterproof", "windproof"],
  description: "Packable shell with taped seams.",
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
  return { image: "aGVsbG8=", mimeType: "image/jpeg", ...overrides };
}

function request(payload: unknown = body()) {
  return new Request("http://localhost/api/wardrobe/analyze", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: typeof payload === "string" ? payload : JSON.stringify(payload),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getSessionFromRequest.mockResolvedValue({ user: { id: "user-1" } });
});

describe("POST /api/wardrobe/analyze", () => {
  it("rejects an unsigned request before reading the photo", async () => {
    mocks.getSessionFromRequest.mockResolvedValueOnce(null);
    const { POST, analyze } = handler();

    const response = await POST(request());

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({ error: "Unauthorized" });
    expect(analyze).not.toHaveBeenCalled();
  });

  it("returns a draft the form can apply without caching it", async () => {
    const { POST, analyze, seen } = handler();

    const response = await POST(request());

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    await expect(response.json()).resolves.toEqual({ draft });
    expect(analyze).toHaveBeenCalledTimes(1);
    expect(seen).toEqual([{ image: "aGVsbG8=", mimeType: "image/jpeg" }]);
  });

  it("accepts a data URL prefix", async () => {
    const { POST, analyze } = handler();

    await POST(request(body({ image: "data:image/jpeg;base64,aGVsbG8=" })));

    expect(analyze).toHaveBeenCalledWith({
      image: "aGVsbG8=",
      mimeType: "image/jpeg",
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
    ["no body at all", null],
  ])("rejects %s without reading anything", async (_case, payload) => {
    const { POST, analyze } = handler();

    const response = await POST(request(payload));

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ error: INVALID_IMAGE });
    expect(analyze).not.toHaveBeenCalled();
  });

  it("rejects a photo past the size cap", async () => {
    const { POST, analyze } = handler();

    const response = await POST(
      request(body({ image: "a".repeat(IMAGE_MAX_CHARS + 1) })),
    );

    expect(response.status).toBe(413);
    await expect(response.json()).resolves.toEqual({ error: IMAGE_TOO_LARGE });
    expect(analyze).not.toHaveBeenCalled();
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
