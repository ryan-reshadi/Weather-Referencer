import { z } from "zod";
import {
  CLOTHING_COLORS,
  FORMALITY_LEVELS,
  type ClothingColor,
  type Formality,
} from "@/lib/style";

export const CLOTHING_CATEGORIES = [
  "top",
  "bottom",
  "outerwear",
  "footwear",
  "accessory",
  "full_body",
] as const;

export type ClothingCategory = (typeof CLOTHING_CATEGORIES)[number];

export const CLOTHING_TYPES = [
  "t-shirt",
  "shirt",
  "long-sleeve",
  "sweater",
  "hoodie",
  "tank-top",
  "pants",
  "jeans",
  "shorts",
  "skirt",
  "leggings",
  "jacket",
  "coat",
  "vest",
  "rain-shell",
  "sneakers",
  "boots",
  "sandals",
  "shoes",
  "hat",
  "scarf",
  "gloves",
  "umbrella",
  "dress",
  "jumpsuit",
  "other",
] as const;

export type ClothingType = (typeof CLOTHING_TYPES)[number];

export const CATEGORY_LABELS: Record<ClothingCategory, string> = {
  top: "Tops",
  bottom: "Bottoms",
  outerwear: "Outerwear",
  footwear: "Footwear",
  accessory: "Accessories",
  full_body: "Full body",
};

export const TYPE_LABELS: Record<ClothingType, string> = {
  "t-shirt": "T-shirt",
  shirt: "Shirt",
  "long-sleeve": "Long-sleeve",
  sweater: "Sweater",
  hoodie: "Hoodie",
  "tank-top": "Tank top",
  pants: "Pants",
  jeans: "Jeans",
  shorts: "Shorts",
  skirt: "Skirt",
  leggings: "Leggings",
  jacket: "Jacket",
  coat: "Coat",
  vest: "Vest",
  "rain-shell": "Rain shell",
  sneakers: "Sneakers",
  boots: "Boots",
  sandals: "Sandals",
  shoes: "Shoes",
  hat: "Hat",
  scarf: "Scarf",
  gloves: "Gloves",
  umbrella: "Umbrella",
  dress: "Dress",
  jumpsuit: "Jumpsuit",
  other: "Other",
};

export const CATEGORY_BY_TYPE: Record<ClothingType, ClothingCategory> = {
  "t-shirt": "top",
  shirt: "top",
  "long-sleeve": "top",
  sweater: "top",
  hoodie: "top",
  "tank-top": "top",
  pants: "bottom",
  jeans: "bottom",
  shorts: "bottom",
  skirt: "bottom",
  leggings: "bottom",
  jacket: "outerwear",
  coat: "outerwear",
  vest: "outerwear",
  "rain-shell": "outerwear",
  sneakers: "footwear",
  boots: "footwear",
  sandals: "footwear",
  shoes: "footwear",
  hat: "accessory",
  scarf: "accessory",
  gloves: "accessory",
  umbrella: "accessory",
  dress: "full_body",
  jumpsuit: "full_body",
  other: "top",
};

export const TYPES_BY_CATEGORY = CLOTHING_CATEGORIES.map((category) => ({
  category,
  label: CATEGORY_LABELS[category],
  types: CLOTHING_TYPES.filter(
    (type) => type !== "other" && CATEGORY_BY_TYPE[type] === category,
  ),
}));

export const DESCRIPTOR_PRESETS = [
  "thin",
  "lightweight",
  "thick",
  "fuzzy",
  "fleece",
  "wool",
  "insulated",
  "waterproof",
  "water-resistant",
  "windproof",
  "breathable",
  "quick-dry",
  "warm",
  "cooling",
  "loose",
  "fitted",
  "short sleeve",
  "three-quarter sleeve",
  "long sleeve",
] as const;

export const DESCRIPTOR_SET = new Set<string>(DESCRIPTOR_PRESETS);

export const descriptorSchema = z
  .string()
  .trim()
  .min(1, "Descriptors cannot be empty.")
  .max(24, "Keep descriptors under 24 characters.")
  .transform((value) => value.toLowerCase());

export const clothingItemInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Give the item a name.")
    .max(80, "Keep the name under 80 characters."),
  type: z.enum(CLOTHING_TYPES, { message: "Choose a clothing type." }),
  category: z.enum(CLOTHING_CATEGORIES).optional(),
  color: z.enum(CLOTHING_COLORS).optional(),
  formality: z.enum(FORMALITY_LEVELS).optional(),
  descriptors: z
    .array(descriptorSchema)
    .max(8, "Use up to 8 descriptors.")
    .default([]),
  description: z
    .string()
    .trim()
    .max(500, "Keep the description under 500 characters.")
    .default(""),
});

export type ClothingItem = {
  id: string;
  name: string;
  type: ClothingType;
  category: ClothingCategory;
  color: ClothingColor | null;
  formality: Formality | null;
  descriptors: string[];
  description: string;
};

export function resolveCategory(
  type: ClothingType,
  selected?: ClothingCategory,
): ClothingCategory | null {
  if (type === "other") {
    return selected ?? null;
  }

  return CATEGORY_BY_TYPE[type];
}

/** The first message per failing field; issues about the whole form map to "form". */
export function fieldErrorsFrom(error: z.ZodError) {
  const fieldErrors: Record<string, string> = {};

  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    fieldErrors[key] ??= issue.message;
  }

  return fieldErrors;
}

export function normalizeDescriptors(descriptors: string[]) {
  return [...new Set(descriptors.map((descriptor) => descriptor.trim().toLowerCase()))]
    .filter(Boolean)
    .slice(0, 8);
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isClothingItemId(value: unknown) {
  return typeof value === "string" && UUID_PATTERN.test(value);
}
