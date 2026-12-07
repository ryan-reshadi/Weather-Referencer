import { NextResponse } from "next/server";
import { methodNotAllowed } from "@/lib/http/method-not-allowed";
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

    let result: GarmentResult;

    try {
      result = await analyze(body.image);
    } catch (error) {
      console.error("Garment analysis failed", error);
      result = { ok: false, failure: "provider-error" };
    }

    if (!result.ok) {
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
