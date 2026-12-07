import "server-only";

import { asc, eq } from "drizzle-orm";
import {
  CATEGORY_BY_TYPE,
  type ClothingCategory,
  type ClothingItem,
  type ClothingType,
} from "@/lib/clothing";
import { db } from "@/lib/db";
import { clothingItems } from "@/lib/db/schema";

export async function getWardrobe(userId: string): Promise<ClothingItem[]> {
  const rows = await db
    .select({
      id: clothingItems.id,
      name: clothingItems.name,
      type: clothingItems.type,
      category: clothingItems.category,
      descriptors: clothingItems.descriptors,
      description: clothingItems.description,
    })
    .from(clothingItems)
    .where(eq(clothingItems.userId, userId))
    .orderBy(asc(clothingItems.category), asc(clothingItems.name));

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    type: row.type as ClothingType,
    category: (row.category as ClothingCategory) ??
      CATEGORY_BY_TYPE[row.type as ClothingType],
    descriptors: row.descriptors,
    description: row.description,
  }));
}
