import { CLOTHING_TYPES, type ClothingType } from "@/lib/clothing";
import type { ClothingColor, Formality } from "@/lib/style";

/**
 * The contract shared by the browser, the endpoint and the provider call.
 *
 * It lives on its own so the client can name a draft without importing the
 * prompt, the response schema or the provider call itself: none of that has any
 * business in a browser bundle.
 */

/**
 * "other" is deliberately absent: a photo of a garment should name a real type,
 * so an unrecognisable shot fails as unreadable instead of landing in "other"
 * with a category nobody chose.
 */
export const CLOTHING_PHOTO_TYPES = CLOTHING_TYPES.filter(
  (type) => type !== "other",
);

export type GarmentImageType = "image/jpeg" | "image/png" | "image/webp";

export type GarmentImage = {
  /** Base64 with no `data:` prefix. */
  image: string;
  mimeType: GarmentImageType;
};

/** Only what the wardrobe form accepts, already inside the app's vocabularies. */
export type GarmentDraft = {
  name: string;
  type: ClothingType;
  color: ClothingColor | null;
  formality: Formality | null;
  descriptors: string[];
  description: string;
};

/** Why a photo produced no draft. The endpoint turns each one into a message. */
export type GarmentFailure =
  | "not-configured"
  | "rate-limited"
  | "provider-error"
  | "unreadable";

export type GarmentResult =
  | { ok: true; draft: GarmentDraft }
  | { ok: false; failure: GarmentFailure };
