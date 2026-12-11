import { DESCRIPTOR_PRESETS, DESCRIPTOR_SET, type ClothingType } from "@/lib/clothing";
import {
  CLOTHING_COLORS,
  FORMALITY_LEVELS,
  parseColor,
  parseFormality,
} from "@/lib/style";
import {
  CLOTHING_PHOTO_TYPES,
  type GarmentDraft,
  type GarmentImage,
  type GarmentResult,
} from "./contract";

// Re-exported so server-side callers keep one import, while the browser reaches
// the contract directly and never loads this module.
export { CLOTHING_PHOTO_TYPES } from "./contract";
export type {
  GarmentDraft,
  GarmentFailure,
  GarmentImage,
  GarmentImageType,
  GarmentResult,
} from "./contract";

const PHOTO_TYPE_SET = new Set<string>(CLOTHING_PHOTO_TYPES);

const NAME_MAX = 80;
const DESCRIPTION_MAX = 500;
const DESCRIPTOR_MAX = 8;

export const DEFAULT_GARMENT_MODEL = "gemini-3.5-flash-lite";

const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models";

/**
 * The provider call gives up well inside the route's `maxDuration`, so a slow
 * model ends in our own 502 message instead of a platform 504.
 */
export const PROVIDER_TIMEOUT_MS = 20_000;

/**
 * A dropped connection is usually the second attempt's to lose, so one retry is
 * worth it. A provider that answered at all is not retried: 429 and 5xx are
 * answers, and repeating them only spends quota.
 */
export const PROVIDER_ATTEMPTS = 2;

/** Below this the retry would abort on arrival, so it is not worth starting. */
const RETRY_MIN_MS = 2_000;

type ProviderAnswer = { response: Response; body: string };

async function postToProvider(
  fetcher: GarmentFetcher,
  url: string,
  apiKey: string,
  payload: string,
  signal: AbortSignal,
): Promise<ProviderAnswer> {
  const response = await fetcher(url, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
    signal,
    body: payload,
  });

  return { response, body: await response.text() };
}

const TYPE_HINTS = CLOTHING_PHOTO_TYPES.join(", ");
const DESCRIPTOR_HINTS = DESCRIPTOR_PRESETS.join(", ");
const COLOUR_HINTS = CLOTHING_COLORS.join(", ");
const FORMALITY_HINTS = FORMALITY_LEVELS.join(", ");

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
  `descriptors: one to eight words from this list that you can actually see: ${DESCRIPTOR_HINTS}.`,
  "A plain or dark piece still shows something, so do not answer with an empty list while the garment is in clear view: fit (loose or fitted), bulk (thin, lightweight or thick) and sleeve length all read from a photo. Leave the list empty only when the shot is too obscured to judge any of those, and then say so in the description, for example \"dark twill, hard to judge from this angle\".",
  "description: one or two sentences about what you can see, under 300 characters.",
  "",
  "Only claim a descriptor you can see. Fabric content, waterproofing, wind resistance and breathability are invisible in a photo, so never guess them: when the material matters, describe how it looks and suggest checking the label, for example \"looks like a midweight knit; check the label for wool\".",
  "Sleeve length is visible, so treat it as a fact rather than a guess: when the sleeves are in frame, add \"long sleeve\" when they reach the wrist, \"short sleeve\" when they end above the elbow, and \"three-quarter sleeve\" when they end at the forearm between elbow and wrist. Pick the one that matches where the hem sits, never round a three-quarter sleeve up to long or down to short, and never add more than one. Sleeveless pieces such as a tank top get none. If the arms are out of frame, cropped, or hidden under another layer, leave sleeve length out.",
  `colour: the closest match from this list, exactly as written: ${COLOUR_HINTS}. Only name a colour you can see. When the photo is black and white, or the light makes the colour unclear, leave colour out.`,
  `formality: one of ${FORMALITY_HINTS}, judged from the cut and details, such as a blazer lapel or a hoodie drawcord. It needs a clear cue: when the cut could be more than one level, leave formality out rather than guess.`,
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
    color: {
      type: "STRING",
      enum: [...CLOTHING_COLORS],
    },
    formality: {
      type: "STRING",
      enum: [...FORMALITY_LEVELS],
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
    color: parseColor(candidate.color),
    formality: parseFormality(candidate.formality),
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
    timeoutMs = PROVIDER_TIMEOUT_MS,
  }: GarmentOptions,
): Promise<GarmentResult> {
  if (!apiKey) return { ok: false, failure: "not-configured" };

  const url = `${ENDPOINT}/${encodeURIComponent(model)}:generateContent`;
  const payload = JSON.stringify({
    systemInstruction: { parts: [{ text: GARMENT_INSTRUCTION }] },
    contents: [
      {
        role: "user",
        parts: [
          { inlineData: { mimeType: image.mimeType, data: image.image } },
        ],
      },
    ],
    generationConfig: {
      temperature: 0,
      responseMimeType: "application/json",
      responseSchema: GARMENT_RESPONSE_SCHEMA,
    },
  });

  // One clock for every attempt, so a retry can never push the call past the
  // budget the route and the browser both rely on.
  const deadline = Date.now() + timeoutMs;

  let answer: ProviderAnswer | null = null;
  let lastError: unknown;

  for (let attempt = 1; attempt <= PROVIDER_ATTEMPTS; attempt += 1) {
    const remaining = deadline - Date.now();

    if (remaining <= 0) break;
    if (attempt > 1 && remaining < RETRY_MIN_MS) break;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), remaining);

    try {
      answer = await postToProvider(
        fetcher,
        url,
        apiKey,
        payload,
        controller.signal,
      );
      break;
    } catch (error) {
      lastError = error;
    } finally {
      clearTimeout(timer);
    }
  }

  if (!answer) {
    console.error("Garment photo could not be read", lastError);
    return { ok: false, failure: "provider-error" };
  }

  const { response, body } = answer;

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
