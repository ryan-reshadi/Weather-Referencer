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
