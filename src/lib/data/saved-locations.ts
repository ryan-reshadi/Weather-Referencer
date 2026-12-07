import "server-only";

import { cache } from "react";
import { desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { savedLocations } from "@/lib/db/schema";
import type { SavedLocation } from "@/lib/saved-locations";

/**
 * The header and the page both ask for the list, so one request should query it
 * once. React's cache is per request in server rendering.
 */
export const getSavedLocations = cache(
  async (userId: string): Promise<SavedLocation[]> => {
    return db
      .select({
        id: savedLocations.id,
        label: savedLocations.label,
        latitude: savedLocations.latitude,
        longitude: savedLocations.longitude,
      })
      .from(savedLocations)
      .where(eq(savedLocations.userId, userId))
      .orderBy(desc(savedLocations.createdAt));
  },
);
