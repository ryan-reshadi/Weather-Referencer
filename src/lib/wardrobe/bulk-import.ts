/**
 * The planning and counting rules for a folder import.
 *
 * Pure by design: the dialog keeps the photos and the drafts, while these
 * helpers decide what is a usable screenshot, what order the folder opens in,
 * and how far the review has come. No DOM, no network.
 */

/** Matches the daily photo-read cap, so a batch never asks for more than one day allows. */
export const MAX_IMPORT_PHOTOS = 20;

/** A batch can never carry more entries than the photos the day allows. */
export const MAX_IMPORT_ENTRIES = MAX_IMPORT_PHOTOS;

export const ACCEPTED_IMPORT_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

const ACCEPTED_EXTENSIONS = [".jpg", ".jpeg", ".png", ".webp"];

export type ImportStatus = "queued" | "reading" | "ready" | "error";

export type ImportableFile = { name: string; type: string };

/**
 * Some systems hand a folder over without a MIME type, so the extension is the
 * fallback. HEIC and GIF are left out: the browser cannot decode HEIC, and the
 * reader already works from JPEG.
 */
export function isImportablePhoto(file: ImportableFile) {
  const type = file.type.trim().toLowerCase();

  if (type) {
    return (ACCEPTED_IMPORT_TYPES as readonly string[]).includes(type);
  }

  const name = file.name.trim().toLowerCase();

  return ACCEPTED_EXTENSIONS.some((extension) => name.endsWith(extension));
}

/** Folder order by name, with IMG_2 before IMG_10, as a person expects. */
export function byFileName(a: ImportableFile, b: ImportableFile) {
  return a.name.localeCompare(b.name, undefined, {
    numeric: true,
    sensitivity: "base",
  });
}

export type ImportPlan<T extends ImportableFile> = {
  /** The photos to read, in folder order. */
  photos: T[];
  /** Files that are not JPG, PNG or WebP. */
  skipped: number;
  /** Acceptable photos left out because the batch was full. */
  overflow: number;
};

export function planImportPhotos<T extends ImportableFile>(
  files: readonly T[],
  max = MAX_IMPORT_PHOTOS,
): ImportPlan<T> {
  const photos = files.filter(isImportablePhoto).sort(byFileName);
  const limit = Math.max(0, max);
  const kept = photos.slice(0, limit);

  return {
    photos: kept,
    skipped: files.length - photos.length,
    overflow: photos.length - kept.length,
  };
}

export type ImportProgress = {
  total: number;
  /** Photos the reader has answered for, one way or another. */
  read: number;
  ready: number;
  checked: number;
};

export function summarizeImport(
  items: readonly { status: ImportStatus; checked: boolean }[],
): ImportProgress {
  let read = 0;
  let ready = 0;
  let checked = 0;

  for (const item of items) {
    if (item.status !== "queued" && item.status !== "reading") read += 1;
    if (item.status !== "ready") continue;

    ready += 1;
    if (item.checked) checked += 1;
  }

  return { total: items.length, read, ready, checked };
}

/**
 * The next ready piece that still needs a look, starting after the current one
 * and wrapping once. Returns -1 when every ready piece is checked, so the
 * review can stop moving and let the person save.
 */
export function nextUncheckedIndex(
  items: readonly { status: ImportStatus; checked: boolean }[],
  from: number,
): number {
  if (items.length === 0) return -1;

  const start = Math.min(Math.max(from, -1), items.length - 1);
  const unchecked = (index: number) => {
    const item = items[index];
    return item?.status === "ready" && !item.checked;
  };

  for (let offset = 1; offset <= items.length; offset += 1) {
    const index = (start + offset) % items.length;

    if (unchecked(index)) return index;
  }

  return -1;
}
