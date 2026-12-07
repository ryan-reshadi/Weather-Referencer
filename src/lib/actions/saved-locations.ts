"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getSavedLocations } from "@/lib/data/saved-locations";
import { db } from "@/lib/db";
import { savedLocations } from "@/lib/db/schema";
import {
  SAVED_LOCATION_LIMIT,
  normalizeSavedLocationLabel,
  savedPlace,
} from "@/lib/saved-locations";
import { requireSession } from "@/lib/session";
import { parseCoordinates } from "@/lib/weather/coordinates";

export type SavedLocationActionState = {
  ok: boolean;
  message?: string;
};

const INVALID_PLACE = "That place could not be saved.";
const ALREADY_SAVED = "That place is already saved.";
const SAVED = "Saved to your places.";
const LIMIT_REACHED = `You can save up to ${SAVED_LOCATION_LIMIT} places. Remove one to add another.`;
const NOT_FOUND = "That saved place could not be found.";
/** Reuses the wording the app's error page already shows for an unexpected failure. */
const SAVE_FAILED = "Something went sideways.";
const REMOVE_FAILED = "That place could not be removed. Try again.";

const identifierSchema = z.uuid();

function revalidatePlaces() {
  revalidatePath("/settings");
  revalidatePath("/forecast");
}

/** A file or other non-text part is not a usable field, so it reads as blank. */
function readText(formData: FormData, key: string) {
  const value = formData.get(key);

  return typeof value === "string" ? value : "";
}

export async function saveLocation(
  _previousState: SavedLocationActionState,
  formData: FormData,
): Promise<SavedLocationActionState> {
  const session = await requireSession();
  const label = normalizeSavedLocationLabel(formData.get("label"));
  const coordinates = parseCoordinates(
    readText(formData, "lat"),
    readText(formData, "lon"),
  );

  if (!label || !coordinates) {
    return { ok: false, message: INVALID_PLACE };
  }

  const place = savedPlace(label, coordinates);

  try {
    const saved = await getSavedLocations(session.user.id);
    const alreadyThere = saved.some(
      (location) =>
        location.latitude === place.latitude &&
        location.longitude === place.longitude,
    );

    if (alreadyThere) return { ok: true, message: ALREADY_SAVED };

    if (saved.length >= SAVED_LOCATION_LIMIT) {
      return { ok: false, message: LIMIT_REACHED };
    }

    const [inserted] = await db
      .insert(savedLocations)
      .values({ userId: session.user.id, ...place })
      .onConflictDoNothing({
        target: [
          savedLocations.userId,
          savedLocations.latitude,
          savedLocations.longitude,
        ],
      })
      .returning({ id: savedLocations.id });

    // A concurrent save of the same place lost the race; it is still saved.
    if (!inserted) return { ok: true, message: ALREADY_SAVED };
  } catch (error) {
    console.error("Saved place could not be created", error);
    return { ok: false, message: SAVE_FAILED };
  }

  revalidatePlaces();

  return { ok: true, message: SAVED };
}

export async function deleteSavedLocation(
  id: string,
): Promise<SavedLocationActionState> {
  const session = await requireSession();
  const identifier = identifierSchema.safeParse(id);

  if (!identifier.success) return { ok: false, message: NOT_FOUND };

  let deleted: { id: string } | undefined;

  try {
    [deleted] = await db
      .delete(savedLocations)
      .where(
        and(
          eq(savedLocations.id, identifier.data),
          eq(savedLocations.userId, session.user.id),
        ),
      )
      .returning({ id: savedLocations.id });
  } catch (error) {
    console.error("Saved place could not be deleted", error);
    return { ok: false, message: REMOVE_FAILED };
  }

  if (!deleted) return { ok: false, message: NOT_FOUND };

  revalidatePlaces();

  return { ok: true, message: "Saved place removed." };
}
