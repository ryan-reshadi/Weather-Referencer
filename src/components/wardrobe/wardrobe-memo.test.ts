// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ClothingItem } from "@/lib/clothing";

const mocks = vi.hoisted(() => ({
  profileItem: vi.fn((item: ClothingItem) => ({
    item,
    warmth: 1,
    rain: 0,
    wind: 0,
    breathability: 1,
    cues: [],
  })),
  deleteClothingItem: vi.fn(),
}));

vi.mock("@/lib/recommendation/attributes", () => ({
  profileItem: mocks.profileItem,
}));

vi.mock("@/lib/actions/clothing", () => ({
  deleteClothingItem: mocks.deleteClothingItem,
  createClothingItem: vi.fn(),
  updateClothingItem: vi.fn(),
}));

import { WardrobeManager } from "./wardrobe-manager";

const items: ClothingItem[] = [
  {
    id: "item-1",
    name: "Wool sweater",
    type: "sweater",
    category: "top",
    color: null,
    formality: null,
    descriptors: [],
    description: "",
  },
  {
    id: "item-2",
    name: "Blue jeans",
    type: "jeans",
    category: "bottom",
    color: null,
    formality: null,
    descriptors: [],
    description: "",
  },
  {
    id: "item-3",
    name: "Rain shell",
    type: "rain-shell",
    category: "outerwear",
    color: null,
    formality: null,
    descriptors: [],
    description: "",
  },
];

beforeEach(() => {
  mocks.profileItem.mockClear();
});

afterEach(cleanup);

describe("WardrobeManager render cost", () => {
  it("does not re-profile every piece while the search text changes", () => {
    render(createElement(WardrobeManager, { items }));

    expect(mocks.profileItem).toHaveBeenCalledTimes(3);

    fireEvent.change(
      screen.getByPlaceholderText("Search names, tags, descriptions"),
      { target: { value: "jeans" } },
    );

    expect(screen.getByText("Blue jeans")).toBeTruthy();
    expect(mocks.profileItem).toHaveBeenCalledTimes(3);
  });
});
