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

  it("maps database rows into clothing items with ISO timestamps", async () => {
    mocks.orderBy.mockResolvedValue([
      {
        id: "item-1",
        userId: "user-1",
        name: "Blue jeans",
        type: "jeans",
        category: "bottom",
        descriptors: ["denim", "thick"],
        description: "Straight-leg denim.",
        createdAt: new Date("2026-12-06T10:00:00.000Z"),
        updatedAt: new Date("2026-12-07T11:30:00.000Z"),
      },
    ]);

    await expect(getWardrobe("user-1")).resolves.toEqual([
      {
        id: "item-1",
        name: "Blue jeans",
        type: "jeans",
        category: "bottom",
        descriptors: ["denim", "thick"],
        description: "Straight-leg denim.",
        createdAt: "2026-12-06T10:00:00.000Z",
        updatedAt: "2026-12-07T11:30:00.000Z",
      },
    ]);
  });

  it("falls back to the category implied by the type", async () => {
    mocks.orderBy.mockResolvedValue([
      {
        id: "item-2",
        userId: "user-1",
        name: "Rain shell",
        type: "rain-shell",
        category: null,
        descriptors: [],
        description: "",
        createdAt: new Date("2026-12-06T10:00:00.000Z"),
        updatedAt: new Date("2026-12-06T10:00:00.000Z"),
      },
    ]);

    const [item] = await getWardrobe("user-1");

    expect(item.category).toBe("outerwear");
  });
});
