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
import { clothingItems } from "@/lib/db/schema";
import { requireSession } from "@/lib/session";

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
