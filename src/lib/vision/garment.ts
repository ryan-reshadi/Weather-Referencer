import {
  CLOTHING_TYPES,
  DESCRIPTOR_PRESETS,
  DESCRIPTOR_SET,
  type ClothingType,
} from "@/lib/clothing";

/**
 * "other" is deliberately absent: a photo of a garment should name a real type,
 * so an unrecognisable shot fails as unreadable instead of landing in "other"
 * with a category nobody chose.
 */
export const CLOTHING_PHOTO_TYPES = CLOTHING_TYPES.filter(
  (type) => type !== "other",
);

const PHOTO_TYPE_SET = new Set<string>(CLOTHING_PHOTO_TYPES);

const NAME_MAX = 80;
const DESCRIPTION_MAX = 500;
const DESCRIPTOR_MAX = 8;

export const DEFAULT_GARMENT_MODEL = "gemini-3.5-flash-lite";

const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models";
const DEFAULT_TIMEOUT_MS = 20_000;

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

const TYPE_HINTS = CLOTHING_PHOTO_TYPES.join(", ");
const DESCRIPTOR_HINTS = DESCRIPTOR_PRESETS.join(", ");

/**
 * The engine downstream only reads type, descriptors and description keywords,
 * so the instruction spends its words on the one thing a photo cannot show:
 * fabric and weather performance.
 */
export const GARMENT_INSTRUCTION = [
  "You describe one garment from a photo so it can be filed in a wardrobe app. Reply with the JSON object only.",
  "",
  `type: the closest match from this list, exactly as written: ${TYPE_HINTS}.`,
  'name: two to five words naming the piece, such as "Olive rain shell".',
  `descriptors: zero to eight words from this list that you can actually see: ${DESCRIPTOR_HINTS}.`,
  "description: one or two sentences about what you can see, under 300 characters.",
  "",
  "Only claim a descriptor you can see. Fabric content, waterproofing, wind resistance and breathability are invisible in a photo, so never guess them: when the material matters, describe how it looks and suggest checking the label, for example \"looks like a midweight knit; check the label for wool\".",
  "If the photo shows no clear garment, return an empty name. Never invent a garment that is not there.",
].join("\n");

/** Gemini's OpenAPI subset, restricted to the app's own enums. */
export const GARMENT_RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    name: { type: "STRING" },
    type: {
      type: "STRING",
      enum: [...CLOTHING_PHOTO_TYPES],
    },
    descriptors: {
      type: "ARRAY",
      maxItems: DESCRIPTOR_MAX,
      items: { type: "STRING", enum: [...DESCRIPTOR_PRESETS] },
    },
    description: { type: "STRING" },
  },
  required: ["name", "type", "descriptors", "description"],
} as const;

function cleanText(value: unknown) {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
}

function knownType(value: unknown): ClothingType | null {
  const type = cleanText(value).toLowerCase();

  return PHOTO_TYPE_SET.has(type) ? (type as ClothingType) : null;
}

/** Drops anything off-vocabulary rather than storing a tag the engine ignores. */
function knownDescriptors(value: unknown) {
  if (!Array.isArray(value)) return [];

  const selected = new Set<string>();

  for (const entry of value) {
    const descriptor = cleanText(entry).toLowerCase();

    if (!DESCRIPTOR_SET.has(descriptor)) continue;

    selected.add(descriptor);
    if (selected.size === DESCRIPTOR_MAX) break;
  }

  return [...selected];
}

/**
 * Narrows a model reply to a valid draft, or nothing. Everything the form and
 * the recommendation engine rely on is enforced here, so a stray value can
 * never reach a wardrobe row.
 */
export function toGarmentDraft(raw: unknown): GarmentDraft | null {
  if (!raw || typeof raw !== "object") return null;

  const candidate = raw as Record<string, unknown>;
  const name = cleanText(candidate.name).slice(0, NAME_MAX);
  const type = knownType(candidate.type);

  if (!type || name.length < 2) return null;

  return {
    name,
    type,
    descriptors: knownDescriptors(candidate.descriptors),
    description: cleanText(candidate.description).slice(0, DESCRIPTION_MAX),
  };
}

function readCandidateText(payload: unknown) {
  if (!payload || typeof payload !== "object") return null;

  const candidates = (payload as { candidates?: unknown }).candidates;
  if (!Array.isArray(candidates)) return null;

  const parts = (candidates[0] as { content?: { parts?: unknown } } | undefined)
    ?.content?.parts;
  if (!Array.isArray(parts)) return null;

  for (const part of parts) {
    const text = (part as { text?: unknown }).text;

    if (typeof text === "string" && text.trim()) return text;
  }

  return null;
}

/** The seam tests replace, so no test can reach the network. */
export type GarmentFetcher = (
  input: string,
  init: RequestInit,
) => Promise<Response>;

export type GarmentOptions = {
  apiKey: string | undefined;
  model?: string | undefined;
  fetcher?: GarmentFetcher;
  timeoutMs?: number;
};

export async function analyzeGarmentImage(
  image: GarmentImage,
  {
    apiKey,
    model = DEFAULT_GARMENT_MODEL,
    fetcher = fetch,
    timeoutMs = DEFAULT_TIMEOUT_MS,
  }: GarmentOptions,
): Promise<GarmentResult> {
  if (!apiKey) return { ok: false, failure: "not-configured" };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let response: Response;
  let body: string;

  try {
    response = await fetcher(
      `${ENDPOINT}/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-goog-api-key": apiKey,
        },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: GARMENT_INSTRUCTION }] },
          contents: [
            {
              role: "user",
              parts: [
                {
                  inlineData: { mimeType: image.mimeType, data: image.image },
                },
              ],
            },
          ],
          generationConfig: {
            temperature: 0,
            responseMimeType: "application/json",
            responseSchema: GARMENT_RESPONSE_SCHEMA,
          },
        }),
      },
    );
    body = await response.text();
  } catch (error) {
    console.error("Garment photo could not be read", error);
    return { ok: false, failure: "provider-error" };
  } finally {
    clearTimeout(timer);
  }

  if (response.status === 429) return { ok: false, failure: "rate-limited" };

  if (!response.ok) {
    // The upstream body can hold a key or a prompt, so log the status only.
    console.error("Garment photo reader answered", response.status);
    return { ok: false, failure: "provider-error" };
  }

  try {
    const text = readCandidateText(JSON.parse(body) as unknown);
    const draft = toGarmentDraft(text ? JSON.parse(text) : null);

    return draft ? { ok: true, draft } : { ok: false, failure: "unreadable" };
  } catch {
    return { ok: false, failure: "unreadable" };
  }
}
