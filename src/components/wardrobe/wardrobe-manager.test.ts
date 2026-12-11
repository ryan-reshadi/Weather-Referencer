// @vitest-environment jsdom
import { createElement } from "react";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import {   afterEach,
  beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  deleteClothingItem: vi.fn(),
  createClothingItem: vi.fn(),
  createClothingItems: vi.fn(),
  updateClothingItem: vi.fn(),
}));

vi.mock("@/lib/actions/clothing", () => mocks);
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

import type { ClothingItem } from "@/lib/clothing";
import { WardrobeManager } from "./wardrobe-manager";

function item(overrides: Partial<ClothingItem> & { id: string; name: string }) {
  return {
    type: "sweater" as const,
    category: "top" as const,
    color: null,
    formality: null,
    descriptors: [],
    description: "",
    ...overrides,
  };
}

const items: ClothingItem[] = [
  item({
    id: "item-1",
    name: "Wool sweater",
    descriptors: ["thick", "wool"],
    description: "Chunky knit for cold mornings.",
  }),
  item({
    id: "item-2",
    name: "Blue jeans",
    type: "jeans",
    category: "bottom",
  }),
];

function renderManager(list: ClothingItem[] = items) {
  return render(createElement(WardrobeManager, { items: list }));
}

beforeAll(() => {
  // jsdom has no <dialog> modal implementation.
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function close() {
    this.open = false;
  };
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

beforeEach(() => {
  mocks.deleteClothingItem.mockResolvedValue({
    ok: true,
    message: "Wardrobe item removed.",
  });
});

describe("WardrobeManager empty state", () => {
  it("invites a first piece when there is nothing in the wardrobe", () => {
    renderManager([]);

    expect(screen.getByText("Your wardrobe is waiting.")).toBeTruthy();
    expect(screen.getByText("Add your first piece")).toBeTruthy();
    expect(screen.queryByText(/Showing/)).toBeNull();
  });

  it("opens the add form from the empty state", () => {
    renderManager([]);

    fireEvent.click(screen.getByText("Add your first piece"));

    expect(screen.getByText("New wardrobe item")).toBeTruthy();
  });

  it("opens the folder import from the empty state", () => {
    renderManager([]);

    fireEvent.click(
      screen.getByRole("button", { name: /Import a folder of photos/ }),
    );

    expect(screen.getByText("Add a whole wardrobe")).toBeTruthy();
  });
});

describe("WardrobeManager list", () => {
  it("shows each piece with its category, type, tags and description", () => {
    renderManager();

    expect(screen.getByText("Showing 2 of 2 pieces.")).toBeTruthy();
    expect(screen.getAllByText("Wool sweater").length).toBeGreaterThan(0);
    expect(screen.getByText("Chunky knit for cold mornings.")).toBeTruthy();
    expect(screen.getByText("thick")).toBeTruthy();
    expect(screen.getByText("wool")).toBeTruthy();
  });

  it("shows the colour and formality under the type", () => {
    renderManager([
      item({
        id: "item-3",
        name: "Olive blazer",
        type: "jacket",
        category: "outerwear",
        color: "olive",
        formality: "smart",
      }),
    ]);

    expect(screen.getByText("Jacket")).toBeTruthy();
    expect(screen.getByText("Olive · Smart casual")).toBeTruthy();
  });

  it("shows one style fact when only one is set", () => {
    renderManager([
      item({ id: "item-3", name: "Wool coat", color: "grey", formality: null }),
    ]);

    expect(screen.getByText("Grey")).toBeTruthy();
    expect(screen.queryByText(/·/)).toBeNull();
  });

  it("keeps the card clean when neither fact is set", () => {
    renderManager([items[0]]);

    expect(screen.queryByText(/·/)).toBeNull();
  });

  it("finds a piece by its colour and by its formality", () => {
    const blazer = item({
      id: "item-3",
      name: "Blazer",
      type: "jacket",
      category: "outerwear",
      color: "olive",
      formality: "smart",
    });
    renderManager([blazer, items[1]]);
    const search = screen.getByPlaceholderText(
      "Search names, tags, descriptions",
    );

    fireEvent.change(search, { target: { value: "olive" } });
    expect(screen.getByText("Showing 1 of 2 pieces.")).toBeTruthy();

    fireEvent.change(search, { target: { value: "smart" } });
    expect(screen.getByText("Showing 1 of 2 pieces.")).toBeTruthy();
  });

  it("uses the singular for a single piece", () => {
    renderManager([items[1]]);

    expect(screen.getByText("Showing 1 of 1 piece.")).toBeTruthy();
  });

  it("filters by search text and can clear the filters", () => {
    renderManager();

    fireEvent.change(screen.getByPlaceholderText("Search names, tags, descriptions"), {
      target: { value: "jeans" },
    });

    expect(screen.getByText("Showing 1 of 2 pieces.")).toBeTruthy();
    expect(screen.queryByText("Chunky knit for cold mornings.")).toBeNull();

    fireEvent.change(screen.getByPlaceholderText("Search names, tags, descriptions"), {
      target: { value: "mittens" },
    });

    expect(screen.getByText("No pieces match that view.")).toBeTruthy();

    fireEvent.click(screen.getByText("Clear filters"));

    expect(screen.getByText("Showing 2 of 2 pieces.")).toBeTruthy();
  });

  it("clears the search with its clear button", () => {
    renderManager();

    const search = screen.getByPlaceholderText(
      "Search names, tags, descriptions",
    );
    fireEvent.change(search, { target: { value: "jeans" } });
    fireEvent.click(screen.getByLabelText("Clear search"));

    expect(screen.getByText("Showing 2 of 2 pieces.")).toBeTruthy();
  });

  it("filters by category and keeps the counts", () => {
    renderManager();

    fireEvent.click(screen.getByRole("button", { name: /Bottoms/ }));

    expect(screen.getByText("Showing 1 of 2 pieces.")).toBeTruthy();
    expect(screen.getByText("Blue jeans")).toBeTruthy();
    expect(screen.queryByText("Chunky knit for cold mornings.")).toBeNull();
    expect(
      screen.getByRole("button", { name: /Bottoms/ }).getAttribute("aria-pressed"),
    ).toBe("true");
  });

  it("opens the edit form for a piece", () => {
    renderManager();

    fireEvent.click(screen.getByLabelText("Edit Wool sweater"));

    expect(screen.getByText("Update this piece")).toBeTruthy();
  });

  it("adds a piece from the toolbar and closes the form again", () => {
    renderManager();

    fireEvent.click(screen.getByRole("button", { name: /Add a piece/ }));

    expect(screen.getByText("New wardrobe item")).toBeTruthy();

    fireEvent.click(screen.getByText("Cancel"));

    expect(screen.queryByText("New wardrobe item")).toBeNull();
  });

  it("opens the folder import from the toolbar", () => {
    renderManager();

    fireEvent.click(screen.getByRole("button", { name: /Import a folder/ }));

    expect(screen.getByText("Add a whole wardrobe")).toBeTruthy();
  });
});

describe("WardrobeManager delete", () => {
  it("asks before removing and reports success", async () => {
    renderManager();

    fireEvent.click(screen.getByLabelText("Delete Blue jeans"));

    expect(screen.getByRole("alert").textContent).toContain(
      "Remove Blue jeans from your wardrobe?",
    );

    fireEvent.click(screen.getByText("Remove"));

    await waitFor(() => {
      expect(mocks.deleteClothingItem).toHaveBeenCalledWith("item-2");
    });
    await waitFor(() => {
      expect(screen.queryByText("Keep it")).toBeNull();
    });
  });

  it("keeps the piece when the request is cancelled", () => {
    renderManager();

    fireEvent.click(screen.getByLabelText("Delete Blue jeans"));
    fireEvent.click(screen.getByText("Keep it"));

    expect(screen.queryByText("Keep it")).toBeNull();
    expect(mocks.deleteClothingItem).not.toHaveBeenCalled();
  });

  it("shows the server's message when the item cannot be removed", async () => {
    mocks.deleteClothingItem.mockResolvedValueOnce({
      ok: false,
      message: "That wardrobe item could not be found.",
    });
    renderManager();

    fireEvent.click(screen.getByLabelText("Delete Blue jeans"));
    fireEvent.click(screen.getByText("Remove"));

    await waitFor(() => {
      expect(
        screen.getByText("That wardrobe item could not be found."),
      ).toBeTruthy();
    });
  });

  it("falls back to a message when the server sends none", async () => {
    mocks.deleteClothingItem.mockResolvedValueOnce({ ok: false });
    renderManager();

    fireEvent.click(screen.getByLabelText("Delete Blue jeans"));
    fireEvent.click(screen.getByText("Remove"));

    await waitFor(() => {
      expect(
        screen.getByText("That item could not be removed."),
      ).toBeTruthy();
    });
  });

  it("falls back to a retry message and clears the pending button", async () => {
    mocks.deleteClothingItem.mockRejectedValueOnce(new Error("network"));
    renderManager();

    fireEvent.click(screen.getByLabelText("Delete Blue jeans"));
    fireEvent.click(screen.getByText("Remove"));

    await waitFor(() => {
      expect(
        screen.getByText("That item could not be removed. Try again."),
      ).toBeTruthy();
    });
    expect(screen.queryByText("Removing…")).toBeNull();
    expect(screen.getByText("Remove")).toBeTruthy();
  });
});
