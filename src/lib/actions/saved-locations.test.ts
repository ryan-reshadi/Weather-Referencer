import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireSession: vi.fn(),
  revalidatePath: vi.fn(),
  getSavedLocations: vi.fn(),
  execute: vi.fn(),
  delete: vi.fn(),
  where: vi.fn(),
  returningDelete: vi.fn(),
  eq: vi.fn((column: unknown, value: unknown) => ({ column, value })),
  and: vi.fn((...conditions: unknown[]) => conditions),
  sql: vi.fn((strings: TemplateStringsArray, ...values: unknown[]) => ({
    text: strings.join("?"),
    values,
  })),
}));

vi.mock("@/lib/session", () => ({ requireSession: mocks.requireSession }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@/lib/data/saved-locations", () => ({
  getSavedLocations: mocks.getSavedLocations,
}));
vi.mock("drizzle-orm", () => ({
  eq: mocks.eq,
  and: mocks.and,
  sql: mocks.sql,
}));
vi.mock("@/lib/db", () => ({
  db: { execute: mocks.execute, delete: mocks.delete },
}));

import { savedLocations } from "@/lib/db/schema";
import { SAVED_LOCATION_LIMIT } from "@/lib/saved-locations";
import { deleteSavedLocation, saveLocation } from "./saved-locations";

const PLACE_ID = "6f1a3c2e-5b7d-4a90-8e21-3c4d5e6f7a8b";

function formData(values: Record<string, string>) {
  const form = new FormData();

  for (const [key, value] of Object.entries(values)) {
    form.append(key, value);
  }

  return form;
}

function brooklynForm() {
  return formData({
    lat: "40.65012",
    lon: "-73.94961",
    label: "  Brooklyn, New York, US  ",
  });
}

function savedRows(count: number) {
  return Array.from({ length: count }, (_, index) => ({
    id: `place-${index}`,
    label: `Place ${index}`,
    latitude: index,
    longitude: index,
  }));
}

function lastInsertQuery() {
  return mocks.execute.mock.calls[0]?.[0] as
    | { text: string; values: unknown[] }
    | undefined;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireSession.mockResolvedValue({ user: { id: "user-1" } });
  mocks.getSavedLocations.mockResolvedValue([]);
  mocks.execute.mockResolvedValue({ rows: [{ id: PLACE_ID }] });
  mocks.delete.mockReturnValue({ where: mocks.where });
  mocks.where.mockReturnValue({ returning: mocks.returningDelete });
  mocks.returningDelete.mockResolvedValue([{ id: PLACE_ID }]);
});

describe("saveLocation", () => {
  it("saves the rounded place for the signed-in user and refreshes both views", async () => {
    const result = await saveLocation({ ok: false }, brooklynForm());

    expect(result).toEqual({ ok: true, message: "Saved to your places." });
    expect(mocks.getSavedLocations).toHaveBeenCalledWith("user-1");
    expect(mocks.execute).toHaveBeenCalledTimes(1);
    expect(lastInsertQuery()?.text).toContain("on conflict do nothing");
    expect(lastInsertQuery()?.values).toEqual(
      expect.arrayContaining([
        "user-1",
        "Brooklyn, New York, US",
        40.6501,
        -73.9496,
        SAVED_LOCATION_LIMIT,
      ]),
    );
    expect(mocks.revalidatePath.mock.calls).toEqual([
      ["/settings"],
      ["/forecast"],
    ]);
  });

  it("does not insert a place that is already saved", async () => {
    mocks.getSavedLocations.mockResolvedValue([
      {
        id: PLACE_ID,
        label: "Brooklyn, New York, US",
        latitude: 40.6501,
        longitude: -73.9496,
      },
    ]);

    const result = await saveLocation({ ok: false }, brooklynForm());

    expect(result).toEqual({ ok: true, message: "That place is already saved." });
    expect(mocks.execute).not.toHaveBeenCalled();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("refuses a new place once the list is full", async () => {
    mocks.getSavedLocations.mockResolvedValue(savedRows(SAVED_LOCATION_LIMIT));

    const result = await saveLocation({ ok: false }, brooklynForm());

    expect(result.ok).toBe(false);
    expect(result.message).toContain(`${SAVED_LOCATION_LIMIT} places`);
    expect(mocks.execute).not.toHaveBeenCalled();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it.each([
    ["a missing label", { lat: "40.65", lon: "-73.94" }],
    ["a blank label", { lat: "40.65", lon: "-73.94", label: "   " }],
    ["missing coordinates", { label: "Brooklyn" }],
    ["unusable coordinates", { lat: "north", lon: "-73.94", label: "Brooklyn" }],
    ["out-of-range coordinates", { lat: "91", lon: "0", label: "Brooklyn" }],
  ])("rejects %s", async (_case, values) => {
    const result = await saveLocation({ ok: false }, formData(values));

    expect(result).toEqual({ ok: false, message: "That place could not be saved." });
    expect(mocks.execute).not.toHaveBeenCalled();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("treats a lost insert race as already saved", async () => {
    mocks.execute
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ present: true }] });

    const result = await saveLocation({ ok: false }, brooklynForm());

    expect(result).toEqual({ ok: true, message: "That place is already saved." });
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("reports the limit when the guarded insert found no room", async () => {
    mocks.execute
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ present: false }] });

    const result = await saveLocation({ ok: false }, brooklynForm());

    expect(result.ok).toBe(false);
    expect(result.message).toContain(`${SAVED_LOCATION_LIMIT} places`);
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("reports a failed save without refreshing the views", async () => {
    mocks.execute.mockRejectedValueOnce(new Error("db down"));
    const error = vi.spyOn(console, "error").mockImplementation(() => {});

    const result = await saveLocation({ ok: false }, brooklynForm());

    expect(result).toEqual({ ok: false, message: "Something went sideways." });
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });

  it("does not save without a session", async () => {
    mocks.requireSession.mockRejectedValueOnce(new Error("NEXT_REDIRECT"));

    await expect(saveLocation({ ok: false }, brooklynForm())).rejects.toThrow(
      "NEXT_REDIRECT",
    );
    expect(mocks.execute).not.toHaveBeenCalled();
  });
});

describe("deleteSavedLocation", () => {
  it("removes the row for its owner and refreshes both views", async () => {
    const result = await deleteSavedLocation(PLACE_ID);

    expect(result).toEqual({ ok: true, message: "Saved place removed." });
    expect(mocks.eq).toHaveBeenCalledWith(savedLocations.id, PLACE_ID);
    expect(mocks.eq).toHaveBeenCalledWith(savedLocations.userId, "user-1");
    expect(mocks.revalidatePath.mock.calls).toEqual([
      ["/settings"],
      ["/forecast"],
    ]);
  });

  it("rejects an identifier that cannot be a row", async () => {
    const result = await deleteSavedLocation("not-a-place");

    expect(result).toEqual({
      ok: false,
      message: "That saved place could not be found.",
    });
    expect(mocks.delete).not.toHaveBeenCalled();
  });

  it("reports a place that is already gone", async () => {
    mocks.returningDelete.mockResolvedValue([]);

    const result = await deleteSavedLocation(PLACE_ID);

    expect(result.ok).toBe(false);
    expect(result.message).toBe("That saved place could not be found.");
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("reports a failed delete without refreshing the views", async () => {
    mocks.returningDelete.mockRejectedValueOnce(new Error("db down"));
    const error = vi.spyOn(console, "error").mockImplementation(() => {});

    const result = await deleteSavedLocation(PLACE_ID);

    expect(result).toEqual({
      ok: false,
      message: "That place could not be removed. Try again.",
    });
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
    error.mockRestore();
  });

  it("does not delete without a session", async () => {
    mocks.requireSession.mockRejectedValueOnce(new Error("NEXT_REDIRECT"));

    await expect(deleteSavedLocation(PLACE_ID)).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.delete).not.toHaveBeenCalled();
  });
});
