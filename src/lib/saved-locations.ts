import { roundCoordinates, type Coordinates } from "@/lib/weather/coordinates";

/** Enough places for a commute and a trip without turning the list into a chore. */
export const SAVED_LOCATION_LIMIT = 12;

/** How many places the account menu offers before pointing at settings. */
export const SAVED_LOCATION_MENU_LIMIT = 5;

/** Matches the forecast's own label cap, so a stored label always round-trips. */
export const SAVED_LOCATION_LABEL_MAX = 120;

export type SavedLocation = {
  id: string;
  label: string;
  latitude: number;
  longitude: number;
};

export type SavedPlace = {
  label: string;
  latitude: number;
  longitude: number;
};

/** Anything that is not usable text reads as no label at all. */
export function normalizeSavedLocationLabel(value: unknown): string | null {
  if (typeof value !== "string") return null;

  const label = value.trim().slice(0, SAVED_LOCATION_LABEL_MAX);

  return label || null;
}

/**
 * The place exactly as it is stored, so a saved row and the forecast it opens
 * agree on the coordinates.
 */
export function savedPlace(label: string, coordinates: Coordinates): SavedPlace {
  return { label, ...roundCoordinates(coordinates) };
}

export function isSavedPlace(
  saved: readonly SavedLocation[],
  coordinates: Coordinates,
): boolean {
  const place = roundCoordinates(coordinates);

  return saved.some(
    (location) =>
      location.latitude === place.latitude &&
      location.longitude === place.longitude,
  );
}
