import { firstParam } from "@/lib/search-params";
import { parseCoordinates, type Coordinates } from "@/lib/weather/coordinates";

export type ForecastSearchParams = {
  lat?: string | string[];
  lon?: string | string[];
  label?: string | string[];
};

export type ForecastTarget = {
  coordinates: Coordinates;
  label: string;
};

export type WardrobeSummary = {
  countLabel: string;
  hint: string;
  actionLabel: string;
};

const FALLBACK_LABEL = "Selected location";
const MAX_LABEL_LENGTH = 120;

/**
 * The forecast needs a usable coordinate pair; without one the page asks for a
 * place instead of calling the weather service.
 */
export function readForecastTarget(
  params: ForecastSearchParams,
): ForecastTarget | null {
  const coordinates = parseCoordinates(
    firstParam(params.lat),
    firstParam(params.lon),
  );

  if (!coordinates) return null;

  const label = firstParam(params.label)?.trim().slice(0, MAX_LABEL_LENGTH);

  return { coordinates, label: label || FALLBACK_LABEL };
}

/** The copy the "where are you headed" screen shows for the current wardrobe. */
export function wardrobeSummary(count: number): WardrobeSummary {
  if (count <= 0) {
    return {
      countLabel: "0 pieces",
      hint: "Add a few pieces now, or choose a location and see the weather first.",
      actionLabel: "Build your wardrobe",
    };
  }

  return {
    countLabel: `${count} ${count === 1 ? "piece" : "pieces"}`,
    hint: "Your pieces are ready. A location is all the forecast needs.",
    actionLabel: "Open wardrobe",
  };
}
