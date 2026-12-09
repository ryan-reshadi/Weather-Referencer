import { describe, expect, it } from "vitest";
import {
  byFileName,
  isImportablePhoto,
  MAX_IMPORT_PHOTOS,
  nextUncheckedIndex,
  planImportPhotos,
  summarizeImport,
  type ImportStatus,
} from "./bulk-import";

type TestFile = { name: string; type: string };

function file(name: string, type = "image/jpeg"): TestFile {
  return { name, type };
}

describe("isImportablePhoto", () => {
  it("accepts the three formats the reader can take", () => {
    for (const type of ["image/jpeg", "image/png", "image/webp"]) {
      expect(isImportablePhoto(file("shot", type))).toBe(true);
    }
  });

  it("refuses HEIC and GIF, which the browser cannot read here", () => {
    expect(isImportablePhoto(file("IMG_1.HEIC", "image/heic"))).toBe(false);
    expect(isImportablePhoto(file("loop.gif", "image/gif"))).toBe(false);
  });

  it("falls back to the extension when the system sends no type", () => {
    expect(isImportablePhoto(file("IMG_2.JPG", ""))).toBe(true);
    expect(isImportablePhoto(file("notes.txt", ""))).toBe(false);
  });
});

describe("planImportPhotos", () => {
  it("keeps photos in folder order, numbers included", () => {
    const plan = planImportPhotos([
      file("IMG_10.jpg"),
      file("IMG_2.jpg"),
      file("IMG_1.jpg"),
    ]);

    expect(plan.photos.map((entry) => entry.name)).toEqual([
      "IMG_1.jpg",
      "IMG_2.jpg",
      "IMG_10.jpg",
    ]);
    expect(plan.skipped).toBe(0);
    expect(plan.overflow).toBe(0);
  });

  it("counts what it left out and why", () => {
    const plan = planImportPhotos([
      file("shirt.jpg"),
      file("clip.gif", "image/gif"),
      file("notes.txt", "text/plain"),
    ]);

    expect(plan.photos.map((entry) => entry.name)).toEqual(["shirt.jpg"]);
    expect(plan.skipped).toBe(2);
    expect(plan.overflow).toBe(0);
  });

  it("caps a batch at the daily read limit", () => {
    const files = Array.from({ length: MAX_IMPORT_PHOTOS + 3 }, (_, index) =>
      file(`photo-${index}.png`, "image/png"),
    );

    const plan = planImportPhotos(files);

    expect(plan.photos).toHaveLength(MAX_IMPORT_PHOTOS);
    expect(plan.overflow).toBe(3);
    expect(plan.skipped).toBe(0);
  });

  it("returns nothing for an empty folder", () => {
    expect(planImportPhotos([])).toEqual({
      photos: [],
      skipped: 0,
      overflow: 0,
    });
  });

  it("orders by name without caring about case", () => {
    expect(byFileName(file("b.jpg"), file("A.jpg"))).toBeGreaterThan(0);
  });
});

describe("summarizeImport", () => {
  it("counts read, ready and checked pieces apart", () => {
    const items: { status: ImportStatus; checked: boolean }[] = [
      { status: "queued", checked: false },
      { status: "reading", checked: false },
      { status: "error", checked: false },
      { status: "ready", checked: true },
      { status: "ready", checked: false },
    ];

    expect(summarizeImport(items)).toEqual({
      total: 5,
      read: 3,
      ready: 2,
      checked: 1,
    });
  });

  it("reads an empty import as all zeroes", () => {
    expect(summarizeImport([])).toEqual({
      total: 0,
      read: 0,
      ready: 0,
      checked: 0,
    });
  });
});

describe("nextUncheckedIndex", () => {
  const items: { status: ImportStatus; checked: boolean }[] = [
    { status: "ready", checked: true },
    { status: "error", checked: false },
    { status: "ready", checked: false },
    { status: "ready", checked: false },
  ];

  it("moves forward to the next piece that still needs a look", () => {
    expect(nextUncheckedIndex(items, 0)).toBe(2);
    expect(nextUncheckedIndex(items, 2)).toBe(3);
  });

  it("wraps once to find an unchecked piece behind the current one", () => {
    expect(nextUncheckedIndex(items, 3)).toBe(2);
  });

  it("stops when every ready piece is checked", () => {
    expect(
      nextUncheckedIndex(
        [
          { status: "ready", checked: true },
          { status: "error", checked: false },
        ],
        0,
      ),
    ).toBe(-1);
  });

  it("handles an empty or one-item review", () => {
    expect(nextUncheckedIndex([], 0)).toBe(-1);
    expect(
      nextUncheckedIndex([{ status: "ready", checked: false }], 0),
    ).toBe(0);
  });
});
