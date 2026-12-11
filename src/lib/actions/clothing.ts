"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import {
  clothingItemInputSchema,
  fieldErrorsFrom,
  isClothingItemId,
  normalizeDescriptors,
  resolveCategory,
  type ClothingCategory,
} from "@/lib/clothing";
import { db } from "@/lib/db";
import { clothingItems, type NewClothingItemRow } from "@/lib/db/schema";
import { requireSession } from "@/lib/session";
import { MAX_IMPORT_ENTRIES } from "@/lib/wardrobe/bulk-import";

export type ClothingActionState = {
  ok: boolean;
  message?: string;
  fieldErrors?: Record<string, string>;
  itemId?: string;
};

const ITEM_NOT_FOUND = "That wardrobe item could not be found.";
const DELETE_FAILED = "That item could not be removed. Try again.";
/** Reuses the wording the app's error page already shows for an unexpected failure. */
const SAVE_FAILED = "Something went sideways.";

const IMPORT_EMPTY = "Choose at least one piece to add.";
const IMPORT_LIMIT = `Add up to ${MAX_IMPORT_ENTRIES} pieces at a time.`;
const IMPORT_INVALID =
  "Some pieces need a name, a type, or a valid style choice. Check the highlighted photos.";
const IMPORT_FAILED = "Those pieces could not be added. Try again.";

export type WardrobeImportEntry = {
  name: string;
  type: string;
  color?: string;
  formality?: string;
  descriptors: string[];
  description: string;
};

export type WardrobeImportState = {
  ok: boolean;
  message?: string;
  /** How many rows were written. */
  added?: number;
  /** Indexes into the submitted batch that failed validation. */
  invalid?: number[];
};

function notFound(): ClothingActionState {
  return { ok: false, message: ITEM_NOT_FOUND };
}

function saveFailed(): ClothingActionState {
  return { ok: false, message: SAVE_FAILED };
}

function revalidateWardrobe() {
  revalidatePath("/wardrobe");
  revalidatePath("/forecast");
}

/** A file or other non-text part is not a usable field, so it reads as blank. */
function readText(formData: FormData, key: string) {
  const value = formData.get(key);

  return typeof value === "string" ? value : "";
}

function readForm(formData: FormData) {
  return {
    name: readText(formData, "name"),
    type: readText(formData, "type"),
    category: readText(formData, "category") || undefined,
    color: readText(formData, "color") || undefined,
    formality: readText(formData, "formality") || undefined,
    descriptors: formData
      .getAll("descriptors")
      .map((value) => (typeof value === "string" ? value : "")),
    description: readText(formData, "description"),
  };
}

function parseForm(formData: FormData) {
  const parsed = clothingItemInputSchema.safeParse(readForm(formData));

  if (!parsed.success) {
    return {
      success: false as const,
      fieldErrors: fieldErrorsFrom(parsed.error),
    };
  }

  const category = resolveCategory(
    parsed.data.type,
    parsed.data.category as ClothingCategory | undefined,
  );

  if (!category) {
    return {
      success: false as const,
      fieldErrors: { category: "Choose a category for this item." },
    };
  }

  return {
    success: true as const,
    data: {
      name: parsed.data.name,
      type: parsed.data.type,
      category,
      color: parsed.data.color ?? null,
      formality: parsed.data.formality ?? null,
      descriptors: normalizeDescriptors(parsed.data.descriptors),
      description: parsed.data.description,
    },
  };
}

export async function createClothingItem(
  _previousState: ClothingActionState,
  formData: FormData,
): Promise<ClothingActionState> {
  const session = await requireSession();
  const parsed = parseForm(formData);

  if (!parsed.success) {
    return { ok: false, fieldErrors: parsed.fieldErrors };
  }

  let inserted: { id: string } | undefined;

  try {
    [inserted] = await db
      .insert(clothingItems)
      .values({
        userId: session.user.id,
        ...parsed.data,
      })
      .returning({ id: clothingItems.id });
  } catch (error) {
    console.error("Wardrobe item could not be created", error);
    return saveFailed();
  }

  if (!inserted) return saveFailed();

  revalidateWardrobe();

  return {
    ok: true,
    message: "Added to your wardrobe.",
    itemId: inserted.id,
  };
}

export async function updateClothingItem(
  _previousState: ClothingActionState,
  formData: FormData,
): Promise<ClothingActionState> {
  const session = await requireSession();
  const id = String(formData.get("id") ?? "");

  if (!isClothingItemId(id)) return notFound();

  const parsed = parseForm(formData);

  if (!parsed.success) {
    return { ok: false, fieldErrors: parsed.fieldErrors };
  }

  let updated: { id: string } | undefined;

  try {
    [updated] = await db
      .update(clothingItems)
      .set({
        ...parsed.data,
        updatedAt: new Date(),
      })
      .where(
        and(eq(clothingItems.id, id), eq(clothingItems.userId, session.user.id)),
      )
      .returning({ id: clothingItems.id });
  } catch (error) {
    console.error("Wardrobe item could not be updated", error);
    return saveFailed();
  }

  if (!updated) return notFound();

  revalidateWardrobe();

  return { ok: true, message: "Wardrobe item updated.", itemId: updated.id };
}

/**
 * Writes a reviewed folder import in one statement. Every entry is checked
 * against the same schema as the single form, and one bad entry rejects the
 * batch with its index instead of saving a partly wrong wardrobe.
 */
export async function createClothingItems(
  entries: WardrobeImportEntry[],
): Promise<WardrobeImportState> {
  const session = await requireSession();

  if (!Array.isArray(entries) || entries.length === 0) {
    return { ok: false, message: IMPORT_EMPTY };
  }

  if (entries.length > MAX_IMPORT_ENTRIES) {
    return { ok: false, message: IMPORT_LIMIT };
  }

  const rows: NewClothingItemRow[] = [];
  const invalid: number[] = [];

  entries.forEach((entry, index) => {
    const value = (entry ?? {}) as Partial<WardrobeImportEntry>;
    const parsed = clothingItemInputSchema.safeParse({
      name: typeof value.name === "string" ? value.name : "",
      type: typeof value.type === "string" ? value.type : "",
      color: value.color || undefined,
      formality: value.formality || undefined,
      descriptors: Array.isArray(value.descriptors) ? value.descriptors : [],
      description:
        typeof value.description === "string" ? value.description : "",
    });

    if (!parsed.success) {
      invalid.push(index);
      return;
    }

    const category = resolveCategory(
      parsed.data.type,
      parsed.data.category as ClothingCategory | undefined,
    );

    if (!category) {
      invalid.push(index);
      return;
    }

    rows.push({
      userId: session.user.id,
      name: parsed.data.name,
      type: parsed.data.type,
      category,
      color: parsed.data.color ?? null,
      formality: parsed.data.formality ?? null,
      descriptors: normalizeDescriptors(parsed.data.descriptors),
      description: parsed.data.description,
    });
  });

  if (invalid.length > 0) {
    return { ok: false, message: IMPORT_INVALID, invalid };
  }

  let inserted: { id: string }[];

  try {
    inserted = await db
      .insert(clothingItems)
      .values(rows)
      .returning({ id: clothingItems.id });
  } catch (error) {
    console.error("Wardrobe items could not be created", error);
    return { ok: false, message: IMPORT_FAILED };
  }

  // A short return means the write did not land as one batch. Say so instead
  // of telling the person that everything is in.
  if (inserted.length !== rows.length) return { ok: false, message: IMPORT_FAILED };

  revalidateWardrobe();

  return {
    ok: true,
    added: inserted.length,
    message: `Added ${inserted.length} ${inserted.length === 1 ? "piece" : "pieces"} to your wardrobe.`,
  };
}

export async function deleteClothingItem(id: string): Promise<ClothingActionState> {
  const session = await requireSession();

  if (!isClothingItemId(id)) return notFound();

  let deleted: { id: string } | undefined;

  try {
    [deleted] = await db
      .delete(clothingItems)
      .where(
        and(
          eq(clothingItems.id, id),
          eq(clothingItems.userId, session.user.id),
        ),
      )
      .returning({ id: clothingItems.id });
  } catch (error) {
    console.error("Wardrobe item could not be deleted", error);
    return { ok: false, message: DELETE_FAILED };
  }

  if (!deleted) return notFound();

  revalidateWardrobe();

  return { ok: true, message: "Wardrobe item removed." };
}
