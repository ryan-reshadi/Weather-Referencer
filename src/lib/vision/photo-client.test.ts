// @vitest-environment jsdom
import { readFile } from "node:fs/promises";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CLIENT_TIMEOUT_MS,
  PHOTO_RETRY,
  PHOTO_TIMEOUT,
  PHOTO_UNREADABLE,
  preparePhoto,
  requestGarmentDraft,
} from "./photo-client";

/**
 * jsdom has no image decoder and no canvas backend, so the browser path is
 * tested against the same interfaces it uses: createImageBitmap, a 2D context,
 * and toDataURL. That is the whole surface preparePhoto depends on.
 */

type FakeBitmap = { width: number; height: number; close: () => void };

let createImageBitmap: ReturnType<typeof vi.fn>;
let canvas: {
  width: number;
  height: number;
  getContext: ReturnType<typeof vi.fn>;
  toDataURL: ReturnType<typeof vi.fn>;
};
let context: { drawImage: ReturnType<typeof vi.fn> };

function bitmap(width: number, height: number): FakeBitmap {
  return { width, height, close: vi.fn() };
}

function photo(name = "shirt.jpg", type = "image/jpeg") {
  return new File(["pixels"], name, { type });
}

/** The drawImage size the code asked the canvas for: (source, dx, dy, w, h). */
function drawnSize() {
  const [, , , width, height] = context.drawImage.mock.calls[0] as number[];
  return { width, height };
}

beforeEach(() => {
  context = { drawImage: vi.fn() };
  canvas = {
    width: 0,
    height: 0,
    getContext: vi.fn(() => context),
    toDataURL: vi.fn(() => "data:image/jpeg;base64,QUJD"),
  };

  createImageBitmap = vi.fn(async () => bitmap(4000, 3000));
  vi.stubGlobal("createImageBitmap", createImageBitmap);
  vi.spyOn(document, "createElement").mockReturnValue(
    canvas as unknown as HTMLElement,
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("preparePhoto sizing", () => {
  it("scales a wide photo down to the long edge", async () => {
    createImageBitmap.mockResolvedValueOnce(bitmap(4000, 3000));

    const prepared = await preparePhoto(photo());

    expect(canvas.width).toBe(1024);
    expect(canvas.height).toBe(768);
    expect(drawnSize()).toEqual({ width: 1024, height: 768 });
    expect(prepared).toEqual({ image: "QUJD", mimeType: "image/jpeg" });
  });

  it("scales a tall photo by its height", async () => {
    createImageBitmap.mockResolvedValueOnce(bitmap(1000, 4000));

    await preparePhoto(photo());

    expect(canvas.width).toBe(256);
    expect(canvas.height).toBe(1024);
  });

  it("leaves a small photo at its own size instead of upscaling", async () => {
    createImageBitmap.mockResolvedValueOnce(bitmap(800, 600));

    await preparePhoto(photo());

    expect(canvas.width).toBe(800);
    expect(canvas.height).toBe(600);
    expect(drawnSize()).toEqual({ width: 800, height: 600 });
  });

  it("rounds a fractional scale to whole pixels", async () => {
    createImageBitmap.mockResolvedValueOnce(bitmap(3000, 2001));

    await preparePhoto(photo());

    expect(canvas.width).toBe(1024);
    expect(canvas.height).toBe(683);
    expect(Number.isInteger(canvas.height)).toBe(true);
  });

  it("always encodes as JPEG", async () => {
    await preparePhoto(photo("shirt.png", "image/png"));

    expect(canvas.toDataURL).toHaveBeenCalledWith("image/jpeg", 0.8);
  });

  it("strips the data URL prefix and keeps only the payload", async () => {
    canvas.toDataURL.mockReturnValueOnce("data:image/jpeg;base64,WFlaMTIz");

    const prepared = await preparePhoto(photo());

    expect(prepared.image).toBe("WFlaMTIz");
    expect(prepared.image).not.toContain("data:");
  });
});

describe("preparePhoto cleanup", () => {
  it("closes the decoded bitmap once it has been drawn", async () => {
    const source = bitmap(1200, 900);
    createImageBitmap.mockResolvedValueOnce(source);

    await preparePhoto(photo());

    expect(source.close).toHaveBeenCalledTimes(1);
  });

  it("closes the bitmap even when drawing fails", async () => {
    const source = bitmap(1200, 900);
    createImageBitmap.mockResolvedValueOnce(source);
    context.drawImage.mockImplementationOnce(() => {
      throw new Error("canvas is tainted");
    });

    await expect(preparePhoto(photo())).rejects.toThrow("canvas is tainted");

    expect(source.close).toHaveBeenCalledTimes(1);
  });

  it("closes the bitmap when the canvas yields no payload", async () => {
    const source = bitmap(1200, 900);
    createImageBitmap.mockResolvedValueOnce(source);
    canvas.toDataURL.mockReturnValueOnce("data:,");

    await expect(preparePhoto(photo())).rejects.toThrow(PHOTO_UNREADABLE);

    expect(source.close).toHaveBeenCalledTimes(1);
  });
});

describe("preparePhoto rejections", () => {
  it("rejects a file that is not an image before decoding it", async () => {
    await expect(
      preparePhoto(photo("notes.pdf", "application/pdf")),
    ).rejects.toThrow(PHOTO_UNREADABLE);

    expect(createImageBitmap).not.toHaveBeenCalled();
  });

  it("rejects a photo the browser cannot decode", async () => {
    createImageBitmap.mockRejectedValueOnce(
      new DOMException("unsupported", "InvalidStateError"),
    );

    await expect(preparePhoto(photo("shirt.heic", "image/heic"))).rejects.toThrow(
      PHOTO_UNREADABLE,
    );
  });

  it("rejects when the canvas has no 2D context", async () => {
    canvas.getContext.mockReturnValueOnce(null);

    await expect(preparePhoto(photo())).rejects.toThrow(PHOTO_UNREADABLE);

    expect(canvas.toDataURL).not.toHaveBeenCalled();
  });

  it("rejects a data URL with no comma", async () => {
    canvas.toDataURL.mockReturnValueOnce("not-a-data-url");

    await expect(preparePhoto(photo())).rejects.toThrow(PHOTO_UNREADABLE);
  });
});

describe("requestGarmentDraft reading", () => {
  const photo = { image: "aGVsbG8=", mimeType: "image/jpeg" as const };

  function replyWith(draft: Record<string, unknown>) {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ draft }), { status: 200 }),
      ),
    );
  }

  it("keeps a colour and a formality from the route", async () => {
    replyWith({
      name: "Olive tee",
      type: "t-shirt",
      color: "olive",
      formality: "casual",
      descriptors: [],
      description: "",
    });

    await expect(requestGarmentDraft(photo)).resolves.toEqual({
      ok: true,
      draft: {
        name: "Olive tee",
        type: "t-shirt",
        color: "olive",
        formality: "casual",
        descriptors: [],
        description: "",
      },
    });
  });

  it("reads off-list style values as no opinion but keeps the draft", async () => {
    replyWith({
      name: "Olive tee",
      type: "t-shirt",
      color: "plum",
      formality: "smart casual",
      descriptors: [],
      description: "",
    });

    const result = await requestGarmentDraft(photo);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.draft.name).toBe("Olive tee");
    expect(result.draft.color).toBeNull();
    expect(result.draft.formality).toBeNull();
  });

  it("reads missing style facts as no opinion", async () => {
    replyWith({
      name: "Olive tee",
      type: "t-shirt",
      descriptors: [],
      description: "",
    });

    const result = await requestGarmentDraft(photo);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.draft.color).toBeNull();
    expect(result.draft.formality).toBeNull();
  });
});

describe("client bundle boundary", () => {
  it("never imports the server prompt module", async () => {
    const source = await readFile("src/lib/vision/photo-client.ts", "utf8");

    expect(source).not.toMatch(/@\/lib\/vision\/garment/);
    expect(source).not.toContain("GARMENT_INSTRUCTION");
    expect(source).not.toContain("GARMENT_RESPONSE_SCHEMA");
    expect(source).not.toContain("process.env");
  });

  it("keeps the prompt out of the shared contract", async () => {
    const source = await readFile("src/lib/vision/contract.ts", "utf8");

    expect(source).not.toContain("GARMENT_INSTRUCTION");
    expect(source).not.toContain("process.env");
    expect(source).not.toContain("generateContent");
  });
});

describe("requestGarmentDraft timing", () => {
  const photo = { image: "aGVsbG8=", mimeType: "image/jpeg" as const };

  it("aborts with its own message when the route is too slow", async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn(
      (_url: string, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(new DOMException("aborted", "AbortError"));
          });
        }),
    );
    vi.stubGlobal("fetch", fetchMock);

    try {
      const pending = requestGarmentDraft(photo);

      await vi.advanceTimersByTimeAsync(CLIENT_TIMEOUT_MS);

      await expect(pending).resolves.toEqual({
        ok: false,
        error: PHOTO_TIMEOUT,
      });
      expect(fetchMock.mock.calls[0][1]?.signal?.aborted).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it("reports a transport failure without blaming the clock", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );

    await expect(requestGarmentDraft(photo)).resolves.toEqual({
      ok: false,
      error: PHOTO_RETRY,
    });
  });

  it("flags a 429 so a folder import can stop spending reads", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ error: "Too many reads." }), {
            status: 429,
          }),
      ),
    );

    await expect(requestGarmentDraft(photo)).resolves.toEqual({
      ok: false,
      error: "Too many reads.",
      rateLimited: true,
    });
  });

  it("keeps the old shape for a failure that is not a 429", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ error: "Nope." }), { status: 502 }),
      ),
    );

    const result = await requestGarmentDraft(photo);

    expect(result).toEqual({ ok: false, error: "Nope." });
    expect(result).not.toHaveProperty("rateLimited");
  });

  it("clears its timer so an answered request cannot abort later", async () => {
    vi.useFakeTimers();
    const seen: (RequestInit | undefined)[] = [];
    const fetchMock = vi.fn(async (_url: string, options?: RequestInit) => {
      seen.push(options);
      return new Response(JSON.stringify({ error: "Nope." }), { status: 502 });
    });
    vi.stubGlobal("fetch", fetchMock);

    try {
      const pending = requestGarmentDraft(photo);

      await expect(pending).resolves.toEqual({ ok: false, error: "Nope." });

      const signal = seen[0]?.signal;
      expect(signal).toBeTruthy();

      await vi.advanceTimersByTimeAsync(CLIENT_TIMEOUT_MS * 2);

      expect(signal?.aborted).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});
