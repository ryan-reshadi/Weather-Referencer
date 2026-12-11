import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  select: vi.fn(),
  from: vi.fn(),
  where: vi.fn(),
  orderBy: vi.fn(),
  eq: vi.fn((column: unknown, value: unknown) => ({ column, value })),
  asc: vi.fn((column: unknown) => ({ column })),
}));

vi.mock("server-only", () => ({}));
vi.mock("drizzle-orm", () => ({ eq: mocks.eq, asc: mocks.asc }));
vi.mock("@/lib/db", () => ({ db: { select: mocks.select } }));

import { clothingItems } from "@/lib/db/schema";
import { getWardrobe } from "./wardrobe";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.select.mockReturnValue({ from: mocks.from });
  mocks.from.mockReturnValue({ where: mocks.where });
  mocks.where.mockReturnValue({ orderBy: mocks.orderBy });
  mocks.orderBy.mockResolvedValue([]);
});

describe("getWardrobe", () => {
  it("scopes the query to the user and sorts by category then name", async () => {
    await getWardrobe("user-1");

    expect(mocks.select).toHaveBeenCalledTimes(1);
    expect(mocks.from).toHaveBeenCalledWith(clothingItems);
    expect(mocks.eq).toHaveBeenCalledWith(clothingItems.userId, "user-1");
    expect(mocks.asc.mock.calls).toEqual([
      [clothingItems.category],
      [clothingItems.name],
    ]);
  });

  it("maps database rows into clothing items", async () => {
    mocks.orderBy.mockResolvedValue([
      {
        id: "item-1",
        name: "Blue jeans",
        type: "jeans",
        category: "bottom",
        color: "blue",
        formality: "casual",
        descriptors: ["denim", "thick"],
        description: "Straight-leg denim.",
      },
    ]);

    await expect(getWardrobe("user-1")).resolves.toEqual([
      {
        id: "item-1",
        name: "Blue jeans",
        type: "jeans",
        category: "bottom",
        color: "blue",
        formality: "casual",
        descriptors: ["denim", "thick"],
        description: "Straight-leg denim.",
      },
    ]);
  });

  it("falls back to the category implied by the type", async () => {
    mocks.orderBy.mockResolvedValue([
      {
        id: "item-2",
        name: "Rain shell",
        type: "rain-shell",
        category: null,
        color: null,
        formality: null,
        descriptors: [],
        description: "",
      },
    ]);

    const [item] = await getWardrobe("user-1");

    expect(item.category).toBe("outerwear");
    expect(item.color).toBeNull();
    expect(item.formality).toBeNull();
  });

  it("reads a stray style value as no opinion", async () => {
    mocks.orderBy.mockResolvedValue([
      {
        id: "item-3",
        name: "Mystery coat",
        type: "coat",
        category: "outerwear",
        color: "plum",
        formality: "smart casual",
        descriptors: [],
        description: "",
      },
    ]);

    const [item] = await getWardrobe("user-1");

    expect(item.color).toBeNull();
    expect(item.formality).toBeNull();
  });
});
