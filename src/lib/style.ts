/**
 * The style facts a wardrobe item can carry: one colour and one formality.
 * Pure module: the item form and the photo reader both import it in the browser.
 */

export const CLOTHING_COLORS = [
  "black",
  "white",
  "grey",
  "beige",
  "navy",
  "blue",
  "green",
  "olive",
  "brown",
  "red",
  "pink",
  "purple",
  "yellow",
  "orange",
] as const;

export type ClothingColor = (typeof CLOTHING_COLORS)[number];

/** Colours that sit with almost anything, so they are not counted as accents. */
export const NEUTRAL_COLORS: ReadonlySet<ClothingColor> = new Set([
  "black",
  "white",
  "grey",
  "beige",
  "navy",
]);

export const FORMALITY_LEVELS = ["casual", "smart", "dressy"] as const;

export type Formality = (typeof FORMALITY_LEVELS)[number];

export const COLOR_LABELS: Record<ClothingColor, string> = {
  black: "Black",
  white: "White",
  grey: "Grey",
  beige: "Beige",
  navy: "Navy",
  blue: "Blue",
  green: "Green",
  olive: "Olive",
  brown: "Brown",
  red: "Red",
  pink: "Pink",
  purple: "Purple",
  yellow: "Yellow",
  orange: "Orange",
};

export const FORMALITY_LABELS: Record<Formality, string> = {
  casual: "Casual",
  smart: "Smart casual",
  dressy: "Dressy",
};

const COLOR_SET: ReadonlySet<string> = new Set(CLOTHING_COLORS);
const FORMALITY_SET: ReadonlySet<string> = new Set(FORMALITY_LEVELS);

/** A stored value reads as a colour only when it is one of the listed values. */
export function parseColor(value: unknown): ClothingColor | null {
  if (typeof value !== "string") return null;

  const normalised = value.trim().toLowerCase();

  return COLOR_SET.has(normalised) ? (normalised as ClothingColor) : null;
}

export function parseFormality(value: unknown): Formality | null {
  if (typeof value !== "string") return null;

  const normalised = value.trim().toLowerCase();

  return FORMALITY_SET.has(normalised) ? (normalised as Formality) : null;
}

export type StyleFacts = {
  color: ClothingColor | null;
  formality: Formality | null;
};

export type StyleFit = { score: number; reason: string | null };
