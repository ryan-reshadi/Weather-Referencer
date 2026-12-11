import { describe, expect, it } from "vitest";
import {
  CLOTHING_COLORS,
  COLOR_LABELS,
  FORMALITY_LABELS,
  FORMALITY_LEVELS,
  NEUTRAL_COLORS,
  parseColor,
  parseFormality,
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
