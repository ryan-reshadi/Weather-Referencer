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
