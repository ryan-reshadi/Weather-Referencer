import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  select: vi.fn(),
  from: vi.fn(),
  where: vi.fn(),
  orderBy: vi.fn(),
  eq: vi.fn((column: unknown, value: unknown) => ({ column, value })),
  desc: vi.fn((column: unknown) => ({ column })),
}));

vi.mock("server-only", () => ({}));
vi.mock("drizzle-orm", () => ({ eq: mocks.eq, desc: mocks.desc }));
vi.mock("@/lib/db", () => ({ db: { select: mocks.select } }));

import { savedLocations } from "@/lib/db/schema";
import { getSavedLocations } from "./saved-locations";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.select.mockReturnValue({ from: mocks.from });
  mocks.from.mockReturnValue({ where: mocks.where });
  mocks.where.mockReturnValue({ orderBy: mocks.orderBy });
  mocks.orderBy.mockResolvedValue([]);
});

describe("getSavedLocations", () => {
  it("scopes the query to the user and sorts newest first", async () => {
    await getSavedLocations("user-1");

    expect(mocks.select).toHaveBeenCalledTimes(1);
    expect(mocks.from).toHaveBeenCalledWith(savedLocations);
    expect(mocks.eq).toHaveBeenCalledWith(savedLocations.userId, "user-1");
    expect(mocks.desc).toHaveBeenCalledWith(savedLocations.createdAt);
  });

  it("returns the stored places", async () => {
    mocks.orderBy.mockResolvedValue([
      {
        id: "place-1",
        label: "Brooklyn, New York, US",
        latitude: 40.6501,
        longitude: -73.9496,
      },
    ]);

    await expect(getSavedLocations("user-1")).resolves.toEqual([
      {
        id: "place-1",
        label: "Brooklyn, New York, US",
        latitude: 40.6501,
        longitude: -73.9496,
      },
    ]);
  });
});
