import { NextResponse } from "next/server";
import { methodNotAllowed } from "@/lib/http/method-not-allowed";
import {
  consumeQuota,
  GLOBAL_VISION_RULE,
  refundQuota,
  VISION_RULE,
} from "@/lib/rate-limit";
import { getSessionFromRequest } from "@/lib/session";
import {
  analyzeGarmentImage,
  DEFAULT_GARMENT_MODEL,
  type GarmentFailure,
  type GarmentImage,
  type GarmentImageType,
  type GarmentResult,
} from "@/lib/vision/garment";

/** The client posts about 120KB; anything near this is a client that skipped the resize. */
export const IMAGE_MAX_CHARS = 2_000_000;

/** The JSON wrapper and a `data:` prefix sit on top of the payload itself. */
const BODY_SLACK = 100_000;

/** A larger declared body is refused before it is parsed. */
export const MAX_BODY_BYTES = IMAGE_MAX_CHARS + BODY_SLACK;

const IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const satisfies readonly GarmentImageType[];

export const INVALID_IMAGE =
  "That photo didn't come through. Try a JPG or PNG.";
export const IMAGE_TOO_LARGE = "That photo is too large. Try a smaller one.";

/** Every failure the user can meet, in the words the form shows. */
export const FAILURE_RESPONSES: Record<
  GarmentFailure,
  { status: number; error: string }
> = {
  "not-configured": {
    status: 503,
    error: "Photo reading isn't set up yet. Add this piece by hand.",
  },
  "rate-limited": {
    status: 429,
    error:
      "Too many photo reads for today. Add this piece by hand, or try again tomorrow.",
  },
  "provider-error": {
    status: 502,
    error: "We couldn't read that photo. Add this piece by hand.",
  },
  unreadable: {
    status: 422,
    error:
      "No clear garment in that photo. Try another shot, or add it by hand.",
  },
};

/** The seam tests replace, so no test can reach the network. */
export type GarmentAnalyzer = (image: GarmentImage) => Promise<GarmentResult>;

export function defaultGarmentAnalyzer(image: GarmentImage) {
  return analyzeGarmentImage(image, {
    apiKey: process.env.GEMINI_API_KEY,
    model: process.env.GEMINI_MODEL || DEFAULT_GARMENT_MODEL,
  });
}

function readOnly() {
  return methodNotAllowed("POST");
}

function invalidImage() {
  return NextResponse.json({ error: INVALID_IMAGE }, { status: 400 });
}

/** `[A-Za-z0-9+/]` only, padded to a whole group. */
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

/** The first bytes of each accepted format, already base64-encoded. */
const IMAGE_SIGNATURES: Record<GarmentImageType, string> = {
  "image/jpeg": "/9j/",
  "image/png": "iVBOR",
  "image/webp": "UklGR",
};

/**
 * The provider bills every call, so a payload that is not actually an image is
 * refused here rather than sent on. Checking the header bytes is enough to stop
 * a text blob from turning into paid traffic; the model still reads the pixels.
 */
function looksLikeImage(base64: string, mimeType: GarmentImageType) {
  if (base64.length % 4 !== 0 || !BASE64.test(base64)) return false;

  return base64.startsWith(IMAGE_SIGNATURES[mimeType]);
}

/** A declared body past the cap is refused before it is buffered and parsed. */
function declaredBodyTooLarge(request: Request) {
  const header = request.headers.get("content-length");
  if (!header) return false;

  const bytes = Number(header);

  return Number.isFinite(bytes) && bytes > MAX_BODY_BYTES;
}

type PhotoBody = { image: string; mimeType: GarmentImageType };

/** Lenient about a `data:` prefix, strict about the result. */
function parseBody(payload: unknown):
  | { ok: true; image: PhotoBody }
  | { ok: false; tooLarge: boolean } {
  if (!payload || typeof payload !== "object") {
    return { ok: false, tooLarge: false };
  }

  const candidate = payload as { image?: unknown; mimeType?: unknown };
  const rawImage =
    typeof candidate.image === "string"
      ? candidate.image.replace(/^data:[^,]+,/, "")
      : "";

  if (!rawImage) return { ok: false, tooLarge: false };
  if (rawImage.length > IMAGE_MAX_CHARS) return { ok: false, tooLarge: true };

  const mimeType = candidate.mimeType;
  if (
    typeof mimeType !== "string" ||
    !IMAGE_TYPES.includes(mimeType as GarmentImageType)
  ) {
    return { ok: false, tooLarge: false };
  }

  if (!looksLikeImage(rawImage, mimeType as GarmentImageType)) {
    return { ok: false, tooLarge: false };
  }

  return { ok: true, image: { image: rawImage, mimeType: mimeType as GarmentImageType } };
}

export function createAnalyzeHandler(
  analyze: GarmentAnalyzer = defaultGarmentAnalyzer,
) {
  async function POST(request: Request): Promise<Response> {
    const session = await getSessionFromRequest(request);

    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (declaredBodyTooLarge(request)) {
      return NextResponse.json({ error: IMAGE_TOO_LARGE }, { status: 413 });
    }

    let payload: unknown;

    try {
      payload = await request.json();
    } catch {
      return invalidImage();
    }

    const body = parseBody(payload);

    if (!body.ok) {
      return body.tooLarge
        ? NextResponse.json({ error: IMAGE_TOO_LARGE }, { status: 413 })
        : invalidImage();
    }

    // Counted after validation, so a malformed request never spends the user's
    // daily budget, and before the provider call, so the budget bounds it. The
    // helper checks the personal cap before the shared breaker.
    const quota = await consumeQuota({
      key: `vision:${session.user.id}`,
      rule: VISION_RULE,
      globalRule: GLOBAL_VISION_RULE,
    });

    if (!quota.allowed) {
      return NextResponse.json(
        {
          error:
            quota.scope === "global"
              ? "Photo reading is at capacity right now. Add this piece by hand, or try again later."
              : FAILURE_RESPONSES["rate-limited"].error,
        },
        {
          status: 429,
          headers: quota.retryAfterSeconds
            ? { "Retry-After": String(quota.retryAfterSeconds) }
            : undefined,
        },
      );
    }

    let result: GarmentResult;

    try {
      result = await analyze(body.image);
    } catch (error) {
      console.error("Garment analysis failed", error);
      result = { ok: false, failure: "provider-error" };
    }

    if (!result.ok) {
      // A missing key is a deployment fault, not a user mistake, so give the
      // counts back instead of locking the account out for a day.
      if (result.failure === "not-configured") {
        await refundQuota({
          key: `vision:${session.user.id}`,
          rule: VISION_RULE,
          globalRule: GLOBAL_VISION_RULE,
        });
      }

      const { status, error } = FAILURE_RESPONSES[result.failure];

      return NextResponse.json({ error }, { status });
    }

    return NextResponse.json(
      { draft: result.draft },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  }

  return { POST, GET: readOnly, PUT: readOnly, PATCH: readOnly, DELETE: readOnly };
}
