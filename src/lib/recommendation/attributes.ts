import type { ClothingItem, ClothingType } from "@/lib/clothing";
import type { ItemProfile } from "./types";

type BaseAttributes = {
  warmth: number;
  rain: number;
  wind: number;
  breathability: number;
};

const TYPE_BASE: Record<ClothingType, BaseAttributes> = {
  "t-shirt": { warmth: 1, rain: 0, wind: 0, breathability: 1.6 },
  shirt: { warmth: 1.8, rain: 0, wind: 0.2, breathability: 1.2 },
  "long-sleeve": { warmth: 2.1, rain: 0, wind: 0.2, breathability: 1.1 },
  sweater: { warmth: 3.4, rain: 0, wind: 0.4, breathability: 0.6 },
  hoodie: { warmth: 3.2, rain: 0.2, wind: 0.5, breathability: 0.5 },
  "tank-top": { warmth: 0.4, rain: 0, wind: 0, breathability: 2 },
  pants: { warmth: 2.8, rain: 0, wind: 0.2, breathability: 0.9 },
  jeans: { warmth: 3.1, rain: 0, wind: 0.4, breathability: 0.5 },
  shorts: { warmth: 0.8, rain: 0, wind: 0, breathability: 1.6 },
  skirt: { warmth: 1.6, rain: 0, wind: 0, breathability: 1.2 },
  leggings: { warmth: 2.2, rain: 0, wind: 0.1, breathability: 0.8 },
  jacket: { warmth: 3.8, rain: 0.8, wind: 1, breathability: 0.4 },
  coat: { warmth: 5.2, rain: 1, wind: 1, breathability: 0.2 },
  vest: { warmth: 2.4, rain: 0.2, wind: 0.5, breathability: 0.6 },
  "rain-shell": { warmth: 2.6, rain: 2, wind: 2, breathability: 0.3 },
  sneakers: { warmth: 1, rain: 0.2, wind: 0.2, breathability: 0.8 },
  boots: { warmth: 2.8, rain: 1.2, wind: 0.4, breathability: 0.4 },
  sandals: { warmth: 0.2, rain: 0, wind: 0, breathability: 1.8 },
  shoes: { warmth: 1.1, rain: 0.2, wind: 0.2, breathability: 0.8 },
  hat: { warmth: 1, rain: 0.2, wind: 0.3, breathability: 0.3 },
  scarf: { warmth: 2, rain: 0, wind: 0.4, breathability: 0.2 },
  gloves: { warmth: 1.6, rain: 0, wind: 0.3, breathability: 0.2 },
  umbrella: { warmth: 0, rain: 2, wind: 0, breathability: 0 },
  dress: { warmth: 1.8, rain: 0, wind: 0, breathability: 1.2 },
  jumpsuit: { warmth: 2.2, rain: 0, wind: 0.1, breathability: 1 },
  other: { warmth: 2, rain: 0, wind: 0, breathability: 1 },
};

type KeywordEffect = {
  terms: string[];
  warmth?: number;
  rain?: number;
  wind?: number;
  breathability?: number;
  cue: string;
};

const KEYWORD_EFFECTS: KeywordEffect[] = [
  {
    terms: ["thin", "light", "lightweight", "light weight", "airy", "sheer"],
    warmth: -1.6,
    breathability: 0.5,
    cue: "lightweight",
  },
  {
    terms: ["thick", "heavy", "chunky", "padded", "insulated", "down", "puffer", "thermal"],
    warmth: 1.8,
    breathability: -0.4,
    cue: "insulated",
  },
  {
    terms: ["fleece", "fleece lined", "wool", "woolen", "merino"],
    warmth: 1.2,
    breathability: -0.1,
    cue: "wool or fleece",
  },
  {
    terms: ["fuzzy", "fluffy", "sherpa"],
    warmth: 0.7,
    cue: "fuzzy",
  },
  {
    terms: ["waterproof", "rainproof", "rain proof", "gore tex", "goretex"],
    rain: 2,
    wind: 0.5,
    cue: "waterproof",
  },
  {
    terms: ["water resistant", "water repellent", "quick dry", "quickdry"],
    rain: 1,
    cue: "water-resistant",
  },
  {
    terms: ["windproof", "wind proof", "wind resistant"],
    wind: 1.5,
    cue: "windproof",
  },
  {
    terms: ["breathable", "mesh", "linen", "cotton", "airy"],
    breathability: 1.2,
    warmth: -0.3,
    cue: "breathable",
  },
  {
    terms: ["cooling", "moisture wicking", "sweat wicking", "wicking"],
    breathability: 1.5,
    warmth: -0.8,
    cue: "cooling",
  },
  {
    terms: ["warm", "cozy", "cosy"],
    warmth: 0.6,
    cue: "warm",
  },
  {
    terms: ["loose", "oversized", "relaxed"],
    breathability: 0.4,
    cue: "loose",
  },
  {
    terms: ["fitted", "slim"],
    warmth: 0.2,
    cue: "fitted",
  },
  {
    terms: [
      "three quarter sleeve",
      "three quarter sleeves",
      "three-quarter sleeve",
      "three-quarter sleeves",
      "3 4 sleeve",
      "3/4 sleeve",
    ],
    warmth: 0.05,
    cue: "three-quarter sleeve",
  },
  {
    terms: ["long sleeve", "long sleeves", "long-sleeved"],
    warmth: 0.3,
    cue: "long sleeve",
  },
  {
    terms: ["short sleeve", "short sleeves", "short-sleeved"],
    warmth: -0.2,
    breathability: 0.2,
    cue: "short sleeve",
  },
];

function normalize(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const KEYWORD_PATTERNS = KEYWORD_EFFECTS.map((effect) => ({
  effect,
  patterns: effect.terms
    .map((term) => normalize(term))
    .filter(Boolean)
    .map((term) => new RegExp(`\\b${escapeRegExp(term)}\\b`)),
}));

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

export function profileItem(item: ClothingItem): ItemProfile {
  const base = TYPE_BASE[item.type] ?? TYPE_BASE.other;
  const text = normalize([...item.descriptors, item.description].join(" "));
  const cues = new Set<string>();

  let warmth = base.warmth;
  let rain = base.rain;
  let wind = base.wind;
  let breathability = base.breathability;

  for (const { effect, patterns } of KEYWORD_PATTERNS) {
    if (!patterns.some((pattern) => pattern.test(text))) continue;

    cues.add(effect.cue);
    warmth += effect.warmth ?? 0;
    rain += effect.rain ?? 0;
    wind += effect.wind ?? 0;
    breathability += effect.breathability ?? 0;
  }

  return {
    item,
    warmth: Math.round(clamp(warmth, 0, 8) * 10) / 10,
    rain: Math.round(clamp(rain, 0, 3) * 10) / 10,
    wind: Math.round(clamp(wind, 0, 3) * 10) / 10,
    breathability: Math.round(clamp(breathability, 0, 3) * 10) / 10,
    cues: [...cues].slice(0, 6),
  };
}

export function profileWardrobe(items: ClothingItem[]) {
  return items.map(profileItem);
}
