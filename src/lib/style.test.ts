import { describe, expect, it } from "vitest";
import {
  CLOTHING_COLORS,
  COLOR_LABELS,
  FORMALITY_LABELS,
  FORMALITY_LEVELS,
  NEUTRAL_COLORS,
  parseColor,
  parseFormality,
  styleFit,
  type ClothingColor,
  type Formality,
} from "./style";

describe("parseColor", () => {
  it("accepts every listed colour once", () => {
    for (const color of CLOTHING_COLORS) {
      expect(parseColor(color)).toBe(color);
    }

    expect(new Set(CLOTHING_COLORS).size).toBe(CLOTHING_COLORS.length);
  });

  it("normalises case and surrounding spaces", () => {
    expect(parseColor(" Olive ")).toBe("olive");
    expect(parseColor("OLIVE")).toBe("olive");
  });

  it("returns null for anything else", () => {
    expect(parseColor("denim")).toBeNull();
    expect(parseColor("smart casual")).toBeNull();
    expect(parseColor(7)).toBeNull();
    expect(parseColor(null)).toBeNull();
    expect(parseColor(undefined)).toBeNull();
  });

  it("labels every colour and keeps navy and olive apart", () => {
    expect(Object.keys(COLOR_LABELS)).toEqual([...CLOTHING_COLORS]);
    expect(COLOR_LABELS.olive).toBe("Olive");
    expect(COLOR_LABELS.navy).toBe("Navy");
    expect(NEUTRAL_COLORS.has("navy")).toBe(true);
    expect(NEUTRAL_COLORS.has("blue")).toBe(false);
    expect(NEUTRAL_COLORS.has("olive")).toBe(false);
  });
});

describe("parseFormality", () => {
  it("accepts every listed level once", () => {
    for (const level of FORMALITY_LEVELS) {
      expect(parseFormality(level)).toBe(level);
    }
  });

  it("normalises case and surrounding spaces", () => {
    expect(parseFormality(" Smart ")).toBe("smart");
    expect(parseFormality("DRESSY")).toBe("dressy");
  });

  it("returns null for anything else", () => {
    expect(parseFormality("smart casual")).toBeNull();
    expect(parseFormality("denim")).toBeNull();
    expect(parseFormality(7)).toBeNull();
    expect(parseFormality(null)).toBeNull();
  });

  it("labels every level with the words the form uses", () => {
    expect(FORMALITY_LABELS).toEqual({
      casual: "Casual",
      smart: "Smart casual",
      dressy: "Dressy",
    });
  });
});

function facts(
  color: ClothingColor | null,
  formality: Formality | null,
) {
  return { color, formality };
}

describe("styleFit", () => {
  it("has no opinion without facts, or with only one fact", () => {
    expect(styleFit([])).toEqual({ score: 0, reason: null });
    expect(styleFit([facts("olive", null)])).toEqual({ score: 0, reason: null });
    expect(styleFit([facts(null, "casual")])).toEqual({ score: 0, reason: null });
  });

  it("adds 0.9 when one formality meets one accent colour", () => {
    expect(
      styleFit([
        facts("olive", "casual"),
        facts("black", "casual"),
        facts("black", "casual"),
      ]),
    ).toEqual({
      score: 0.9,
      reason: "One formality, and colours that sit together.",
    });
  });

  it("keeps only the colour term for a span of one", () => {
    expect(
      styleFit([
        facts("olive", "casual"),
        facts("black", "smart"),
        facts("black", null),
      ]),
    ).toEqual({ score: 0.4, reason: "Colours that sit together." });
  });

  it("takes the formality penalty when two accents cancel the colour term", () => {
    expect(
      styleFit([
        facts("olive", "casual"),
        facts("blue", "dressy"),
        facts("black", null),
      ]),
    ).toEqual({ score: -0.9, reason: null });
  });

  it("keeps the formality sentence when the total lands on zero", () => {
    expect(
      styleFit([
        facts("olive", "casual"),
        facts("blue", "casual"),
        facts("red", "casual"),
      ]),
    ).toEqual({ score: 0, reason: "One formality across the outfit." });
  });

  it("clamps a span of two with three accents to -0.9", () => {
    expect(
      styleFit([
        facts("olive", "casual"),
        facts("blue", "dressy"),
        facts("red", "dressy"),
      ]),
    ).toEqual({ score: -0.9, reason: null });
  });

  it("rewards two known neutral colours even with no accent", () => {
    expect(styleFit([facts("black", "casual"), facts("white", "smart")])).toEqual({
      score: 0.4,
      reason: "Colours that sit together.",
    });
  });

  it("counts a single known colour as no opinion", () => {
    expect(
      styleFit([
        facts("olive", null),
        facts(null, null),
        facts(null, null),
      ]),
    ).toEqual({ score: 0, reason: null });
  });

  it("needs two pieces for each term", () => {
    // One piece with both facts.
    expect(styleFit([facts("olive", "casual")])).toEqual({
      score: 0,
      reason: null,
    });
    // One fact each, on separate pieces.
    expect(
      styleFit([facts("olive", null), facts(null, "casual")]),
    ).toEqual({ score: 0, reason: null });
  });

  it("ignores a piece with no facts beside pieces that have them", () => {
    expect(
      styleFit([
        facts("olive", "casual"),
        facts("black", "casual"),
        facts(null, null),
      ]),
    ).toEqual({
      score: 0.9,
      reason: "One formality, and colours that sit together.",
    });
  });

  it("scores a colour-only outfit with the colour sentence", () => {
    expect(styleFit([facts("olive", null), facts("black", null)])).toEqual({
      score: 0.4,
      reason: "Colours that sit together.",
    });
  });

  it("scores a formality-only outfit with the formality sentence", () => {
    expect(
      styleFit([facts(null, "casual"), facts(null, "casual")]),
    ).toEqual({ score: 0.5, reason: "One formality across the outfit." });
  });
});
