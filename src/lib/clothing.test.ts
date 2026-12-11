import { describe, expect, it } from "vitest";
import {
  CLOTHING_CATEGORIES,
  TYPES_BY_CATEGORY,
  clothingItemInputSchema,
  fieldErrorsFrom,
  isClothingItemId,
  normalizeDescriptors,
  resolveCategory,
} from "./clothing";

describe("resolveCategory", () => {
  it("files known types automatically and ignores a conflicting selection", () => {
    expect(resolveCategory("jeans", "top")).toBe("bottom");
    expect(resolveCategory("rain-shell")).toBe("outerwear");
    expect(resolveCategory("dress", "top")).toBe("full_body");
  });

  it("requires a category for an 'other' item", () => {
    expect(resolveCategory("other", "accessory")).toBe("accessory");
    expect(resolveCategory("other")).toBeNull();
  });
});

describe("normalizeDescriptors", () => {
  it("trims, lowercases, deduplicates, and caps descriptors", () => {
    const descriptors = normalizeDescriptors([
      " Wool ",
      "wool",
      "Thin",
      "one",
      "two",
      "three",
      "four",
      "five",
      "six",
      "seven",
    ]);

    expect(descriptors).toEqual([
      "wool",
      "thin",
      "one",
      "two",
      "three",
      "four",
      "five",
      "six",
    ]);
  });
});

describe("clothingItemInputSchema", () => {
  it("trims text and supplies empty defaults", () => {
    const parsed = clothingItemInputSchema.parse({
      name: "  Blue jeans  ",
      type: "jeans",
      description: "  Dark denim.  ",
    });

    expect(parsed).toEqual({
      name: "Blue jeans",
      type: "jeans",
      descriptors: [],
      description: "Dark denim.",
    });
  });

  it("accepts a colour and a formality from the lists", () => {
    const parsed = clothingItemInputSchema.parse({
      name: "Olive tee",
      type: "t-shirt",
      color: "olive",
      formality: "casual",
    });

    expect(parsed.color).toBe("olive");
    expect(parsed.formality).toBe("casual");
  });

  it("accepts an item without style facts", () => {
    const parsed = clothingItemInputSchema.parse({
      name: "Blue jeans",
      type: "jeans",
    });

    expect(parsed.color).toBeUndefined();
    expect(parsed.formality).toBeUndefined();
  });

  it("rejects values outside the style lists", () => {
    const parsed = clothingItemInputSchema.safeParse({
      name: "Blue jeans",
      type: "jeans",
      color: "denim",
      formality: "Smart Casual",
    });

    expect(parsed.success).toBe(false);
    if (parsed.success) return;

    const paths = parsed.error.issues.map((issue) => issue.path[0]);
    expect(paths).toEqual(expect.arrayContaining(["color", "formality"]));
  });

  it("reports invalid names, types, categories, and descriptor counts", () => {
    const parsed = clothingItemInputSchema.safeParse({
      name: "a",
      type: "spacesuit",
      category: "hat",
      descriptors: Array.from({ length: 9 }, (_, index) => `tag-${index}`),
    });

    expect(parsed.success).toBe(false);
    if (parsed.success) return;

    const paths = parsed.error.issues.map((issue) => issue.path[0]);
    expect(paths).toEqual(
      expect.arrayContaining(["name", "type", "category", "descriptors"]),
    );
  });
});

describe("clothing vocabulary", () => {
  it("offers types for every category and excludes the catch-all type", () => {
    expect(TYPES_BY_CATEGORY).toHaveLength(CLOTHING_CATEGORIES.length);
    expect(
      TYPES_BY_CATEGORY.every((group) => group.types.length > 0),
    ).toBe(true);
    expect(
      TYPES_BY_CATEGORY.flatMap((group) => group.types),
    ).not.toContain("other");
  });

  it("accepts UUID item ids only", () => {
    expect(
      isClothingItemId("c5f4b8d0-9b8a-4b5e-8f0c-3a6b9c2d1e4f"),
    ).toBe(true);
    expect(isClothingItemId("not-a-uuid")).toBe(false);
    expect(isClothingItemId("")).toBe(false);
  });
});
describe("fieldErrorsFrom", () => {
  it("keeps the first message for each failing field", () => {
    const parsed = clothingItemInputSchema.safeParse({
      name: "a",
      type: "spacesuit",
    });

    if (parsed.success) throw new Error("expected the item to be rejected");

    expect(fieldErrorsFrom(parsed.error)).toEqual({
      name: "Give the item a name.",
      type: "Choose a clothing type.",
    });
  });

  it("files a rule about the whole form under form", () => {
    const withWholeFormRule = clothingItemInputSchema.refine(() => false, {
      message: "That item cannot be saved.",
    });
    const parsed = withWholeFormRule.safeParse({
      name: "Blue jeans",
      type: "jeans",
    });

    if (parsed.success) throw new Error("expected the item to be rejected");

    expect(fieldErrorsFrom(parsed.error)).toEqual({
      form: "That item cannot be saved.",
    });
  });
});
