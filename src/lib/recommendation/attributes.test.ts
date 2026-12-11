import { describe, expect, it } from "vitest";
import type { ClothingItem } from "@/lib/clothing";
import { profileItem } from "./attributes";

function piece(descriptors: string[]): ClothingItem {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    name: "Test piece",
    type: "t-shirt",
    category: "top",
    color: null,
    formality: null,
    descriptors,
    description: "",
  };
}

describe("sleeve length tags", () => {
  it("warms a long sleeve more than a short one", () => {
    expect(profileItem(piece(["short sleeve"])).warmth).toBeLessThan(
      profileItem(piece(["long sleeve"])).warmth,
    );
  });

  it("keeps a three-quarter sleeve between short and long", () => {
    const short = profileItem(piece(["short sleeve"])).warmth;
    const threeQuarter = profileItem(piece(["three-quarter sleeve"])).warmth;
    const long = profileItem(piece(["long sleeve"])).warmth;

    expect(threeQuarter).toBeGreaterThan(short);
    expect(threeQuarter).toBeLessThan(long);
    expect(profileItem(piece(["three-quarter sleeve"])).cues).toContain(
      "three-quarter sleeve",
    );
  });

  it("does not read a three-quarter sleeve as a long one", () => {
    const cues = profileItem(piece(["three-quarter sleeve"])).cues;

    expect(cues).not.toContain("long sleeve");
    expect(cues).not.toContain("short sleeve");
  });

  it("reports the sleeve length as a cue", () => {
    expect(profileItem(piece(["long sleeve"])).cues).toContain("long sleeve");
    expect(profileItem(piece(["short sleeve"])).cues).toContain("short sleeve");
  });

  it("reads the plural form the description uses", () => {
    const item = { ...piece([]), description: "Rolled long sleeves." };

    expect(profileItem(item).cues).toContain("long sleeve");
  });

  it("leaves the profile alone when no sleeve length was given", () => {
    const plain = profileItem(piece([]));

    expect(plain.cues).not.toContain("long sleeve");
    expect(plain.cues).not.toContain("short sleeve");
  });
});
