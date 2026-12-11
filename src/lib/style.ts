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

/** Plain values for the form's swatch chip; they do not use the app palette. */
export const COLOR_SWATCHES: Record<ClothingColor, string> = {
  black: "#1a1a1a",
  white: "#ffffff",
  grey: "#9ca3af",
  beige: "#d8c3a5",
  navy: "#1e3a5f",
  blue: "#3b82f6",
  green: "#22c55e",
  olive: "#6b7f3a",
  brown: "#8b5e3c",
  red: "#ef4444",
  pink: "#ec4899",
  purple: "#8b5cf6",
  yellow: "#eab308",
  orange: "#f97316",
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

const BOTH_TERMS_REASON = "One formality, and colours that sit together.";
const FORMALITY_REASON = "One formality across the outfit.";
const COLORS_REASON = "Colours that sit together.";

/**
 * Breaks near-ties only: one formality across the outfit and a calm palette
 * each add or remove at most 0.9.
 */
export function styleFit(items: readonly StyleFacts[]): StyleFit {
  const formalities = items
    .map((item) => item.formality)
    .filter((value): value is Formality => value !== null);
  const colours = items
    .map((item) => item.color)
    .filter((value): value is ClothingColor => value !== null);

  let band = 0;

  if (formalities.length >= 2) {
    const indexes = formalities.map((value) => FORMALITY_LEVELS.indexOf(value));
    const span = Math.max(...indexes) - Math.min(...indexes);

    band = span === 0 ? 0.5 : span === 1 ? 0 : -0.9;
  }

  let accents = 0;

  if (colours.length >= 2) {
    const accentCount = new Set(
      colours.filter((color) => !NEUTRAL_COLORS.has(color)),
    ).size;

    accents = accentCount <= 1 ? 0.4 : accentCount === 2 ? 0 : -0.5;
  }

  const score = Math.max(-0.9, Math.min(0.9, band + accents));
  const reason =
    band > 0 && accents > 0
      ? BOTH_TERMS_REASON
      : band > 0
        ? FORMALITY_REASON
        : accents > 0
          ? COLORS_REASON
          : null;

  return { score, reason };
}
