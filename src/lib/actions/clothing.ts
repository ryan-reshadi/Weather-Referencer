"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import {
  clothingItemInputSchema,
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

function readForm(formData: FormData) {
  return {
    name: String(formData.get("name") ?? ""),
    type: String(formData.get("type") ?? ""),
    category: String(formData.get("category") ?? "") || undefined,
    descriptors: formData
      .getAll("descriptors")
      .map((value) => String(value)),
    description: String(formData.get("description") ?? ""),
  };
}

function parseForm(formData: FormData) {
  const parsed = clothingItemInputSchema.safeParse(readForm(formData));

  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};

    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "form");
      fieldErrors[key] ??= issue.message;
    }

    return { success: false as const, fieldErrors };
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

  const [inserted] = await db
    .insert(clothingItems)
    .values({
      userId: session.user.id,
      ...parsed.data,
    })
    .returning({ id: clothingItems.id });

  revalidatePath("/wardrobe");
  revalidatePath("/forecast");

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

  if (!isClothingItemId(id)) {
    return { ok: false, message: "That wardrobe item could not be found." };
  }

  const parsed = parseForm(formData);

  if (!parsed.success) {
    return { ok: false, fieldErrors: parsed.fieldErrors };
  }

  const [updated] = await db
    .update(clothingItems)
    .set({
      ...parsed.data,
      updatedAt: new Date(),
    })
    .where(
      and(eq(clothingItems.id, id), eq(clothingItems.userId, session.user.id)),
    )
    .returning({ id: clothingItems.id });

  if (!updated) {
    return { ok: false, message: "That wardrobe item could not be found." };
  }

  revalidatePath("/wardrobe");
  revalidatePath("/forecast");

  return { ok: true, message: "Wardrobe item updated.", itemId: updated.id };
}

export async function deleteClothingItem(id: string): Promise<ClothingActionState> {
  const session = await requireSession();

  if (!isClothingItemId(id)) {
    return { ok: false, message: "That wardrobe item could not be found." };
  }

  const [deleted] = await db
    .delete(clothingItems)
    .where(
      and(eq(clothingItems.id, id), eq(clothingItems.userId, session.user.id)),
    )
    .returning({ id: clothingItems.id });

  if (!deleted) {
    return { ok: false, message: "That wardrobe item could not be found." };
  }

  revalidatePath("/wardrobe");
  revalidatePath("/forecast");

  return { ok: true, message: "Wardrobe item removed." };
}
