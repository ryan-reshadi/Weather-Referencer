import { parseColor, parseFormality } from "@/lib/style";
import { CLOTHING_PHOTO_TYPES, type GarmentDraft } from "@/lib/vision/contract";

export type PreparedPhoto = {
  image: string;
  mimeType: "image/jpeg";
};

export type PhotoResult =
  | { ok: true; draft: GarmentDraft }
  /** `rateLimited` lets a batch stop spending reads once the day's quota is gone. */
  | { ok: false; error: string; rateLimited?: boolean };

export const PHOTO_UNREADABLE =
  "We couldn't read that photo. Add this piece by hand.";
export const PHOTO_RETRY =
  "We couldn't reach the photo reader. Add this piece by hand.";
export const PHOTO_TIMEOUT =
  "That photo took too long to read. Add this piece by hand.";

/**
 * Long enough for the route to finish its own provider abort and answer, short
 * enough to land inside the platform's `maxDuration`. The server's message is
 * the one worth showing, so the browser waits for it instead of racing it.
 */
export const CLIENT_TIMEOUT_MS = 30_000;

/** Vision does not need more than this, and it keeps the request near 120KB. */
const MAX_EDGE = 1024;
const JPEG_QUALITY = 0.8;

function readBase64(dataUrl: string) {
  const comma = dataUrl.indexOf(",");

  return comma === -1 ? "" : dataUrl.slice(comma + 1);
}

/**
 * Downscales in the browser so the request stays small: the form posts the
 * result through a route handler instead of hitting a Server Action's 1MB cap.
 * Throws for anything the browser cannot decode, including most HEIC files.
 */
export async function preparePhoto(file: File): Promise<PreparedPhoto> {
  if (!file.type.startsWith("image/")) throw new Error(PHOTO_UNREADABLE);

  let bitmap: ImageBitmap;

  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error(PHOTO_UNREADABLE);
  }

  try {
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;

    const context = canvas.getContext("2d");
    if (!context) throw new Error(PHOTO_UNREADABLE);

    context.drawImage(bitmap, 0, 0, width, height);

    const image = readBase64(canvas.toDataURL("image/jpeg", JPEG_QUALITY));
    if (!image) throw new Error(PHOTO_UNREADABLE);

    return { image, mimeType: "image/jpeg" };
  } finally {
    bitmap.close();
  }
}

function readDraft(payload: unknown): GarmentDraft | null {
  if (!payload || typeof payload !== "object") return null;

  const draft = (payload as { draft?: unknown }).draft;
  if (!draft || typeof draft !== "object") return null;

  const candidate = draft as Record<string, unknown>;
  const { name, type, description } = candidate;

  if (typeof name !== "string" || name.length < 2) return null;
  if (typeof type !== "string") return null;
  if (!(CLOTHING_PHOTO_TYPES as readonly string[]).includes(type)) return null;

  const descriptors = Array.isArray(candidate.descriptors)
    ? candidate.descriptors.filter((value): value is string => typeof value === "string")
    : [];

  return {
    name,
    type: type as GarmentDraft["type"],
    color: parseColor(candidate.color),
    formality: parseFormality(candidate.formality),
    descriptors,
    description: typeof description === "string" ? description : "",
  };
}

function readError(payload: unknown) {
  if (!payload || typeof payload !== "object") return null;

  const error = (payload as { error?: unknown }).error;

  return typeof error === "string" && error ? error : null;
}

/** Posts the photo and returns either a draft or a message meant for the form. */
export async function requestGarmentDraft(
  photo: PreparedPhoto,
): Promise<PhotoResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CLIENT_TIMEOUT_MS);

  let response: Response;

  try {
    response = await fetch("/api/wardrobe/analyze", {
      method: "POST",
      headers: { "content-type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify(photo),
    });
  } catch (error) {
    return {
      ok: false,
      error:
        (error as { name?: string } | null)?.name === "AbortError"
          ? PHOTO_TIMEOUT
          : PHOTO_RETRY,
    };
  } finally {
    clearTimeout(timer);
  }

  const payload = await response.json().catch(() => null);

  if (!response.ok) {
    const error = readError(payload) ?? PHOTO_UNREADABLE;

    // Only a 429 carries the flag, so every other failure keeps the shape it
    // always had.
    return response.status === 429
      ? { ok: false, error, rateLimited: true }
      : { ok: false, error };
  }

  const draft = readDraft(payload);

  return draft ? { ok: true, draft } : { ok: false, error: PHOTO_UNREADABLE };
}
