import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const insertReturning = vi.fn();
  const insertValues = vi.fn(() => ({ returning: insertReturning }));
  const updateReturning = vi.fn();
  const updateWhere = vi.fn(() => ({ returning: updateReturning }));
  const updateSet = vi.fn(() => ({ where: updateWhere }));
  const deleteReturning = vi.fn();
  const deleteWhere = vi.fn(() => ({ returning: deleteReturning }));

  return {
    requireSession: vi.fn(),
    revalidatePath: vi.fn(),
    insertValues,
    insertReturning,
    updateSet,
    updateWhere,
    updateReturning,
    deleteWhere,
    deleteReturning,
    db: {
      insert: vi.fn(() => ({ values: insertValues })),
      update: vi.fn(() => ({ set: updateSet })),
      delete: vi.fn(() => ({ where: deleteWhere })),
    },
  };
});

vi.mock("@/lib/session", () => ({ requireSession: mocks.requireSession }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@/lib/db", () => ({ db: mocks.db }));

import {
  createClothingItem,
  createClothingItems,
  deleteClothingItem,
  updateClothingItem,
  type ClothingActionState,
} from "./clothing";
import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";

const USER_ID = "user-1";
const ITEM_ID = "c5f4b8d0-9b8a-4b5e-8f0c-3a6b9c2d1e4f";
const INITIAL_STATE: ClothingActionState = { ok: false };

function whereQuery(call: unknown[]) {
  return new PgDialect().sqlToQuery(call[0] as SQL);
}

function formData(values: Record<string, string | string[]>) {
  const form = new FormData();

  for (const [key, value] of Object.entries(values)) {
    if (Array.isArray(value)) {
      value.forEach((entry) => form.append(key, entry));
    } else {
      form.append(key, value);
    }
  }

  return form;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireSession.mockResolvedValue({ user: { id: USER_ID } });
  mocks.insertReturning.mockResolvedValue([{ id: ITEM_ID }]);
  mocks.updateReturning.mockResolvedValue([{ id: ITEM_ID }]);
  mocks.deleteReturning.mockResolvedValue([{ id: ITEM_ID }]);
});

describe("createClothingItem", () => {
  it("normalizes a valid item and scopes it to the signed-in user", async () => {
    const state = await createClothingItem(
      INITIAL_STATE,
      formData({
        name: "  Test rain shell  ",
        type: "rain-shell",
        descriptors: ["Waterproof", "waterproof", "windproof"],
        description: "  Packable shell.  ",
      }),
    );

    expect(state).toEqual({
      ok: true,
      message: "Added to your wardrobe.",
      itemId: ITEM_ID,
    });
    expect(mocks.insertValues).toHaveBeenCalledWith({
      userId: USER_ID,
      name: "Test rain shell",
      type: "rain-shell",
      category: "outerwear",
      color: null,
      formality: null,
      descriptors: ["waterproof", "windproof"],
      description: "Packable shell.",
    });
    expect(mocks.revalidatePath.mock.calls).toEqual([
      ["/wardrobe"],
      ["/forecast"],
    ]);
  });

  it("stores the colour and formality the form sends", async () => {
    await createClothingItem(
      INITIAL_STATE,
      formData({
        name: "Olive tee",
        type: "t-shirt",
        color: "olive",
        formality: "casual",
      }),
    );

    expect(mocks.insertValues).toHaveBeenCalledWith(
      expect.objectContaining({ color: "olive", formality: "casual" }),
    );
  });

  it("stores an empty style choice as no opinion", async () => {
    await createClothingItem(
      INITIAL_STATE,
      formData({
        name: "Olive tee",
        type: "t-shirt",
        color: "",
        formality: "",
      }),
    );

    expect(mocks.insertValues).toHaveBeenCalledWith(
      expect.objectContaining({ color: null, formality: null }),
    );
  });

  it("reports an off-list colour as a field error", async () => {
    const state = await createClothingItem(
      INITIAL_STATE,
      formData({ name: "Blue jeans", type: "jeans", color: "denim" }),
    );

    expect(state).toMatchObject({
      ok: false,
      fieldErrors: { color: expect.any(String) },
    });
    expect(mocks.db.insert).not.toHaveBeenCalled();
  });

  it("returns field errors for malformed input without writing", async () => {
    const state = await createClothingItem(
      INITIAL_STATE,
      formData({ name: "A", type: "spacesuit" }),
    );

    expect(state.ok).toBe(false);
    expect(state.fieldErrors).toMatchObject({
      name: expect.any(String),
      type: expect.any(String),
    });
    expect(mocks.db.insert).not.toHaveBeenCalled();
  });

  it("treats a non-text name as missing instead of storing it", async () => {
    const form = formData({ name: "Test shell", type: "rain-shell" });
    form.set("name", new Blob(["not a name"]));

    const state = await createClothingItem(INITIAL_STATE, form);

    expect(state).toMatchObject({
      ok: false,
      fieldErrors: { name: expect.any(String) },
    });
    expect(mocks.db.insert).not.toHaveBeenCalled();
  });

  it("treats a non-text descriptor as empty instead of storing it", async () => {
    const form = formData({ name: "Test shell", type: "rain-shell" });
    form.append("descriptors", new Blob(["waterproof"]));

    const state = await createClothingItem(INITIAL_STATE, form);

    expect(state).toMatchObject({
      ok: false,
      fieldErrors: { descriptors: expect.any(String) },
    });
    expect(mocks.db.insert).not.toHaveBeenCalled();
  });

  it("requires a category when the type is other", async () => {
    const state = await createClothingItem(
      INITIAL_STATE,
      formData({ name: "Mystery layer", type: "other" }),
    );

    expect(state).toMatchObject({
      ok: false,
      fieldErrors: { category: "Choose a category for this item." },
    });
    expect(mocks.db.insert).not.toHaveBeenCalled();
  });

  it("does not write when the session check redirects", async () => {
    mocks.requireSession.mockRejectedValueOnce(new Error("NEXT_REDIRECT"));

    await expect(
      createClothingItem(
        INITIAL_STATE,
        formData({ name: "Test shell", type: "rain-shell" }),
      ),
    ).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.db.insert).not.toHaveBeenCalled();
  });
});

describe("updateClothingItem", () => {
  it("updates a valid owned item", async () => {
    const state = await updateClothingItem(
      INITIAL_STATE,
      formData({
        id: ITEM_ID,
        name: "Updated jeans",
        type: "jeans",
        description: "Dark denim.",
      }),
    );

    expect(state).toEqual({
      ok: true,
      message: "Wardrobe item updated.",
      itemId: ITEM_ID,
    });
    expect(mocks.updateSet).toHaveBeenCalledWith({
      name: "Updated jeans",
      type: "jeans",
      category: "bottom",
      color: null,
      formality: null,
      descriptors: [],
      description: "Dark denim.",
      updatedAt: expect.any(Date),
    });
    expect(mocks.updateWhere).toHaveBeenCalledTimes(1);
    expect(mocks.revalidatePath.mock.calls).toEqual([
      ["/wardrobe"],
      ["/forecast"],
    ]);
  });

  it("stores the style facts on an update", async () => {
    await updateClothingItem(
      INITIAL_STATE,
      formData({
        id: ITEM_ID,
        name: "Blue jeans",
        type: "jeans",
        color: "blue",
        formality: "smart",
      }),
    );

    expect(mocks.updateSet).toHaveBeenCalledWith(
      expect.objectContaining({ color: "blue", formality: "smart" }),
    );
  });

  it("scopes the update to the signed-in owner", async () => {
    await updateClothingItem(
      INITIAL_STATE,
      formData({ id: ITEM_ID, name: "Jeans", type: "jeans" }),
    );

    const query = whereQuery(mocks.updateWhere.mock.calls[0] as unknown[]);

    expect(query.sql).toContain('"clothing_items"."id"');
    expect(query.sql).toContain('"clothing_items"."user_id"');
    expect(query.params).toContain(ITEM_ID);
    expect(query.params).toContain(USER_ID);
  });

  it("rejects a malformed id before querying", async () => {
    const state = await updateClothingItem(
      INITIAL_STATE,
      formData({ id: "not-a-uuid", name: "Jeans", type: "jeans" }),
    );

    expect(state).toEqual({
      ok: false,
      message: "That wardrobe item could not be found.",
    });
    expect(mocks.db.update).not.toHaveBeenCalled();
  });

  it("treats a missing or foreign item as not found", async () => {
    mocks.updateReturning.mockResolvedValueOnce([]);

    const state = await updateClothingItem(
      INITIAL_STATE,
      formData({ id: ITEM_ID, name: "Jeans", type: "jeans" }),
    );

    expect(state).toEqual({
      ok: false,
      message: "That wardrobe item could not be found.",
    });
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("does not query with malformed item fields", async () => {
    const state = await updateClothingItem(
      INITIAL_STATE,
      formData({ id: ITEM_ID, name: "A", type: "spacesuit" }),
    );

    expect(state.ok).toBe(false);
    expect(state.fieldErrors).toMatchObject({
      name: expect.any(String),
      type: expect.any(String),
    });
    expect(mocks.db.update).not.toHaveBeenCalled();
  });

  it("does not write when the session check redirects", async () => {
    mocks.requireSession.mockRejectedValueOnce(new Error("NEXT_REDIRECT"));

    await expect(
      updateClothingItem(
        INITIAL_STATE,
        formData({ id: ITEM_ID, name: "Jeans", type: "jeans" }),
      ),
    ).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.db.update).not.toHaveBeenCalled();
  });
});

describe("deleteClothingItem", () => {
  it("removes a valid owned item", async () => {
    const state = await deleteClothingItem(ITEM_ID);

    expect(state).toEqual({
      ok: true,
      message: "Wardrobe item removed.",
    });
    expect(mocks.deleteWhere).toHaveBeenCalledTimes(1);
    expect(mocks.revalidatePath.mock.calls).toEqual([
      ["/wardrobe"],
      ["/forecast"],
    ]);
  });

  it("scopes the delete to the signed-in owner", async () => {
    await deleteClothingItem(ITEM_ID);

    const query = whereQuery(mocks.deleteWhere.mock.calls[0] as unknown[]);

    expect(query.sql).toContain('"clothing_items"."id"');
    expect(query.sql).toContain('"clothing_items"."user_id"');
    expect(query.params).toContain(ITEM_ID);
    expect(query.params).toContain(USER_ID);
  });

  it("rejects a malformed id before querying", async () => {
    const state = await deleteClothingItem("not-a-uuid");

    expect(state).toEqual({
      ok: false,
      message: "That wardrobe item could not be found.",
    });
    expect(mocks.db.delete).not.toHaveBeenCalled();
  });

  it("treats a non-string id as not found before querying", async () => {
    const state = await deleteClothingItem(42 as unknown as string);

    expect(state).toEqual({
      ok: false,
      message: "That wardrobe item could not be found.",
    });
    expect(mocks.db.delete).not.toHaveBeenCalled();
  });

  it("treats a missing or foreign item as not found", async () => {
    mocks.deleteReturning.mockResolvedValueOnce([]);

    const state = await deleteClothingItem(ITEM_ID);

    expect(state).toEqual({
      ok: false,
      message: "That wardrobe item could not be found.",
    });
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("does not write when the session check redirects", async () => {
    mocks.requireSession.mockRejectedValueOnce(new Error("NEXT_REDIRECT"));

    await expect(deleteClothingItem(ITEM_ID)).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.db.delete).not.toHaveBeenCalled();
  });
});
describe("createClothingItems", () => {
  beforeEach(() => {
    // The batch tests set their own write result, so no once-queue may leak
    // into the single-item failure tests that follow.
    mocks.insertReturning.mockReset();
    mocks.insertReturning.mockResolvedValue([{ id: "a" }, { id: "b" }]);
  });

  afterEach(() => {
    mocks.insertReturning.mockReset();
    mocks.insertReturning.mockResolvedValue([{ id: ITEM_ID }]);
  });

  const batch = [
    {
      name: "  Olive shell  ",
      type: "rain-shell",
      descriptors: ["Waterproof", "waterproof", "windproof"],
      description: "  Packable.  ",
    },
    {
      name: "Blue jeans",
      type: "jeans",
      descriptors: [],
      description: "",
    },
  ];

  it("writes a reviewed batch in one statement for the signed-in user", async () => {
    mocks.insertReturning.mockResolvedValueOnce([{ id: "a" }, { id: "b" }]);

    const state = await createClothingItems(batch);

    expect(state).toEqual({
      ok: true,
      added: 2,
      message: "Added 2 pieces to your wardrobe.",
    });
    expect(mocks.insertValues).toHaveBeenCalledWith([
      {
        userId: USER_ID,
        name: "Olive shell",
        type: "rain-shell",
        category: "outerwear",
        color: null,
        formality: null,
        descriptors: ["waterproof", "windproof"],
        description: "Packable.",
      },
      {
        userId: USER_ID,
        name: "Blue jeans",
        type: "jeans",
        category: "bottom",
        color: null,
        formality: null,
        descriptors: [],
        description: "",
      },
    ]);
    expect(mocks.revalidatePath.mock.calls).toEqual([
      ["/wardrobe"],
      ["/forecast"],
    ]);
  });

  it("stores style facts from a batch entry", async () => {
    mocks.insertReturning.mockResolvedValueOnce([{ id: "a" }]);

    const state = await createClothingItems([
      {
        name: "Olive tee",
        type: "t-shirt",
        color: "olive",
        formality: "casual",
        descriptors: [],
        description: "",
      },
    ]);

    expect(state).toMatchObject({ ok: true, added: 1 });
    expect(mocks.insertValues).toHaveBeenCalledWith([
      expect.objectContaining({ color: "olive", formality: "casual" }),
    ]);
  });

  it("rejects an off-list style value with its index", async () => {
    const state = await createClothingItems([
      batch[1],
      {
        name: "Olive tee",
        type: "t-shirt",
        color: "denim",
        descriptors: [],
        description: "",
      },
    ]);

    expect(state).toMatchObject({ ok: false, invalid: [1] });
    expect(mocks.db.insert).not.toHaveBeenCalled();
  });

  it("uses the singular for one piece", async () => {
    mocks.insertReturning.mockResolvedValueOnce([{ id: "a" }]);

    const state = await createClothingItems([batch[1]]);

    expect(state).toMatchObject({
      ok: true,
      added: 1,
      message: "Added 1 piece to your wardrobe.",
    });
  });

  it("rejects the batch with the failing indexes and writes nothing", async () => {
    const state = await createClothingItems([
      batch[1],
      { name: "A", type: "spacesuit", descriptors: [], description: "" },
      { name: "Mystery", type: "other", descriptors: [], description: "" },
    ]);

    expect(state).toMatchObject({
      ok: false,
      invalid: [1, 2],
      message: expect.any(String),
    });
    expect(mocks.db.insert).not.toHaveBeenCalled();
  });

  it("rejects an other piece because an import never picks a category", async () => {
    mocks.insertReturning.mockResolvedValueOnce([{ id: "a" }]);

    const state = await createClothingItems([
      { name: "Mystery layer", type: "other", descriptors: [], description: "" },
    ]);

    expect(state).toMatchObject({ ok: false, invalid: [0] });
    expect(mocks.db.insert).not.toHaveBeenCalled();
  });

  it("refuses an empty batch before writing", async () => {
    const state = await createClothingItems([]);

    expect(state).toEqual({
      ok: false,
      message: "Choose at least one piece to add.",
    });
    expect(mocks.requireSession).toHaveBeenCalledTimes(1);
    expect(mocks.db.insert).not.toHaveBeenCalled();
  });

  it("refuses a batch past the import cap", async () => {
    const state = await createClothingItems(
      Array.from({ length: 21 }, (_, index) => ({
        name: `Piece ${index}`,
        type: "jeans",
        descriptors: [],
        description: "",
      })),
    );

    expect(state).toEqual({
      ok: false,
      message: "Add up to 20 pieces at a time.",
    });
    expect(mocks.db.insert).not.toHaveBeenCalled();
  });

  it("reports a failed write instead of throwing", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    mocks.insertReturning.mockRejectedValueOnce(new Error("database down"));

    try {
      const state = await createClothingItems(batch);

      expect(state).toEqual({
        ok: false,
        message: "Those pieces could not be added. Try again.",
      });
      expect(mocks.revalidatePath).not.toHaveBeenCalled();
      expect(consoleError).toHaveBeenCalled();
    } finally {
      consoleError.mockRestore();
    }
  });

  it("refuses to claim success when fewer rows came back", async () => {
    mocks.insertReturning.mockResolvedValueOnce([{ id: "a" }]);

    const state = await createClothingItems(batch);

    expect(state).toEqual({
      ok: false,
      message: "Those pieces could not be added. Try again.",
    });
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("does not write when the session check redirects", async () => {
    mocks.requireSession.mockRejectedValueOnce(new Error("NEXT_REDIRECT"));

    await expect(createClothingItems(batch)).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.db.insert).not.toHaveBeenCalled();
  });
});

describe("dependency failures", () => {
  it("reports a failed create instead of throwing", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    mocks.insertReturning.mockRejectedValueOnce(new Error("database down"));

    try {
      const state = await createClothingItem(
        INITIAL_STATE,
        formData({ name: "Test shell", type: "rain-shell" }),
      );

      expect(state).toEqual({ ok: false, message: "Something went sideways." });
      expect(mocks.revalidatePath).not.toHaveBeenCalled();
      expect(consoleError).toHaveBeenCalled();
    } finally {
      consoleError.mockRestore();
    }
  });

  it("reports a create that wrote no row", async () => {
    mocks.insertReturning.mockResolvedValueOnce([]);

    const state = await createClothingItem(
      INITIAL_STATE,
      formData({ name: "Test shell", type: "rain-shell" }),
    );

    expect(state).toEqual({ ok: false, message: "Something went sideways." });
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("reports a failed delete instead of throwing", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    mocks.deleteReturning.mockRejectedValueOnce(new Error("database down"));

    try {
      const state = await deleteClothingItem(ITEM_ID);

      expect(state).toEqual({
        ok: false,
        message: "That item could not be removed. Try again.",
      });
      expect(mocks.revalidatePath).not.toHaveBeenCalled();
      expect(consoleError).toHaveBeenCalled();
    } finally {
      consoleError.mockRestore();
    }
  });

  it("reports a failed update instead of throwing", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    mocks.updateReturning.mockRejectedValueOnce(new Error("database down"));

    try {
      const state = await updateClothingItem(
        INITIAL_STATE,
        formData({ id: ITEM_ID, name: "Jeans", type: "jeans" }),
      );

      expect(state).toEqual({ ok: false, message: "Something went sideways." });
      expect(mocks.revalidatePath).not.toHaveBeenCalled();
      expect(consoleError).toHaveBeenCalled();
    } finally {
      consoleError.mockRestore();
    }
  });
});

describe("form input edges", () => {
  it("reports missing name and type instead of writing", async () => {
    const state = await createClothingItem(INITIAL_STATE, new FormData());

    expect(state).toMatchObject({
      ok: false,
      fieldErrors: {
        name: expect.any(String),
        type: expect.any(String),
      },
    });
    expect(mocks.db.insert).not.toHaveBeenCalled();
  });

  it("rejects a blank name and too many descriptors", async () => {
    const state = await createClothingItem(
      INITIAL_STATE,
      formData({
        name: "   ",
        type: "jeans",
        descriptors: Array.from({ length: 9 }, (_, index) => `tag-${index}`),
      }),
    );

    expect(state.ok).toBe(false);
    expect(state.fieldErrors).toMatchObject({
      name: expect.any(String),
      descriptors: expect.any(String),
    });
    expect(mocks.db.insert).not.toHaveBeenCalled();
  });

  it("rejects an oversized name before writing", async () => {
    const state = await createClothingItem(
      INITIAL_STATE,
      formData({ name: "x".repeat(81), type: "jeans" }),
    );

    expect(state).toMatchObject({
      ok: false,
      fieldErrors: { name: expect.any(String) },
    });
    expect(mocks.db.insert).not.toHaveBeenCalled();
  });

  it("treats an update without an id as not found", async () => {
    const state = await updateClothingItem(
      INITIAL_STATE,
      formData({ name: "Blue jeans", type: "jeans" }),
    );

    expect(state).toEqual({
      ok: false,
      message: "That wardrobe item could not be found.",
    });
    expect(mocks.db.update).not.toHaveBeenCalled();
  });
});
