import type { Location } from "./types";

type LabelSource = Pick<Location, "name" | "admin1" | "countryCode">;

export function locationLabel(location: LabelSource) {
  return [location.name, location.admin1, location.countryCode]
    .filter(Boolean)
    .join(", ");
}

export function locationSearchPath(query: string) {
  return `/api/locations?q=${encodeURIComponent(query)}`;
}

/** The forecast is URL-backed, so a saved place opens the same page a search does. */
export function forecastPath(location: {
  latitude: number;
  longitude: number;
  label: string;
}) {
  const params = new URLSearchParams({
    lat: String(location.latitude),
    lon: String(location.longitude),
    label: location.label,
  });

  return `/forecast?${params.toString()}`;
}
