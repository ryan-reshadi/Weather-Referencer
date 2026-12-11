// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireSession: vi.fn(),
  revalidatePath: vi.fn(),
  insertReturning: vi.fn(),
  updateReturning: vi.fn(),
  deleteReturning: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/session", () => ({ requireSession: mocks.requireSession }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@/lib/db", () => ({
  db: {
    insert: () => ({ values: () => ({ returning: mocks.insertReturning }) }),
    update: () => ({
      set: () => ({ where: () => ({ returning: mocks.updateReturning }) }),
    }),
    delete: () => ({ where: () => ({ returning: mocks.deleteReturning }) }),
  },
}));

import type { ClothingItem } from "@/lib/clothing";
import { WardrobeManager } from "./wardrobe-manager";

const ITEM: ClothingItem = {
  id: "c5f4b8d0-9b8a-4b5e-8f0c-3a6b9c2d1e4f",
  name: "Blue jeans",
  type: "jeans",
  category: "bottom",
  color: null,
  formality: null,
  descriptors: [],
  description: "",
};

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function close() {
    this.open = false;
  };
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireSession.mockResolvedValue({ user: { id: "user-1" } });
  mocks.insertReturning.mockRejectedValue(new Error("database down"));
  mocks.updateReturning.mockRejectedValue(new Error("database down"));
  mocks.deleteReturning.mockRejectedValue(new Error("database down"));
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("wardrobe failures through the rendered UI", () => {
  it("shows the retry message when the delete write fails", async () => {
    render(createElement(WardrobeManager, { items: [ITEM] }));

    fireEvent.click(screen.getByLabelText("Delete Blue jeans"));
    fireEvent.click(screen.getByText("Remove"));

    await waitFor(() => {
      expect(
        screen.getByText("That item could not be removed. Try again."),
      ).toBeTruthy();
    });
    expect(mocks.deleteReturning).toHaveBeenCalledTimes(1);
  });

  it("shows a failure message when the create write fails", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    render(createElement(WardrobeManager, { items: [] }));

    fireEvent.click(screen.getByText("Add your first piece"));
    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "Rain shell" },
    });
    fireEvent.submit(document.querySelector("form")!);

    await waitFor(() => {
      expect(screen.getByText("Something went sideways.")).toBeTruthy();
    });

    expect(mocks.insertReturning).toHaveBeenCalledTimes(1);
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
    expect(consoleError).toHaveBeenCalled();
  });
});
