import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireSession: vi.fn(),
  getWardrobe: vi.fn(),
}));

vi.mock("@/lib/session", () => ({ requireSession: mocks.requireSession }));
vi.mock("@/lib/data/wardrobe", () => ({ getWardrobe: mocks.getWardrobe }));
vi.mock("@/components/wardrobe/wardrobe-manager", () => ({
  WardrobeManager: ({ items }: { items: unknown[] }) => `manager:${items.length}`,
}));

import WardrobePage from "./page";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireSession.mockResolvedValue({ user: { id: "user-1" } });
  mocks.getWardrobe.mockResolvedValue([]);
});

describe("WardrobePage", () => {
  it("reads only the signed-in user's wardrobe", async () => {
    mocks.getWardrobe.mockResolvedValueOnce([{ id: "item-1" }]);

    const html = renderToStaticMarkup(await WardrobePage());

    expect(mocks.getWardrobe).toHaveBeenCalledWith("user-1");
    expect(html).toContain("manager:1");
  });

  it("does not read the wardrobe without a session", async () => {
    mocks.requireSession.mockRejectedValueOnce(new Error("NEXT_REDIRECT"));

    await expect(WardrobePage()).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.getWardrobe).not.toHaveBeenCalled();
  });
});
