export type Coordinates = {
  latitude: number;
  longitude: number;
};

export function isValidCoordinates(latitude: number, longitude: number) {
  return (
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    Math.abs(latitude) <= 90 &&
    Math.abs(longitude) <= 180
  );
}

/** Weather does not need meter precision, and a stable value keeps repeat saves together. */
const COORDINATE_STEP = 1e4;

export function roundCoordinates({
  latitude,
  longitude,
}: Coordinates): Coordinates {
  return {
    latitude: Math.round(latitude * COORDINATE_STEP) / COORDINATE_STEP,
    longitude: Math.round(longitude * COORDINATE_STEP) / COORDINATE_STEP,
  };
}

export function parseCoordinates(
  latitudeValue?: string,
  longitudeValue?: string,
): Coordinates | null {
  if (!latitudeValue?.trim() || !longitudeValue?.trim()) return null;

  const latitude = Number(latitudeValue);
  const longitude = Number(longitudeValue);

  return isValidCoordinates(latitude, longitude)
    ? { latitude, longitude }
    : null;
}
