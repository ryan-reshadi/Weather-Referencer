import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ClothingItem } from "@/lib/clothing";

const mocks = vi.hoisted(() => ({
  requireSession: vi.fn(),
  getWardrobe: vi.fn(),
  manager: vi.fn<(props: { items: ClothingItem[] }) => string>(
    () => "manager",
  ),
}));

vi.mock("@/lib/session", () => ({ requireSession: mocks.requireSession }));
vi.mock("@/lib/data/wardrobe", () => ({ getWardrobe: mocks.getWardrobe }));
vi.mock("@/components/wardrobe/wardrobe-manager", () => ({
  WardrobeManager: mocks.manager,
}));

import WardrobePage from "./page";

const ITEM: ClothingItem = {
  id: "item-1",
  name: "Cotton tee",
  type: "t-shirt",
  category: "top",
  descriptors: [],
  description: "",
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireSession.mockResolvedValue({ user: { id: "user-1" } });
  mocks.getWardrobe.mockResolvedValue([ITEM]);
});

describe("WardrobePage", () => {
  it("loads the session wardrobe and passes it to the manager", async () => {
    const page = await WardrobePage();
    const html = renderToStaticMarkup(page);

    expect(html).toBe("manager");
    expect(mocks.getWardrobe).toHaveBeenCalledWith("user-1");
    expect(mocks.manager.mock.calls[0]?.[0]).toEqual({ items: [ITEM] });
  });

  it("lets a wardrobe read failure reach the error boundary", async () => {
    mocks.getWardrobe.mockRejectedValueOnce(new Error("database down"));

    await expect(WardrobePage()).rejects.toThrow("database down");
    expect(mocks.manager).not.toHaveBeenCalled();
  });

  it("does not load a wardrobe when the session gate redirects", async () => {
    mocks.requireSession.mockRejectedValueOnce(new Error("NEXT_REDIRECT"));

    await expect(WardrobePage()).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.getWardrobe).not.toHaveBeenCalled();
    expect(mocks.manager).not.toHaveBeenCalled();
  });
});
