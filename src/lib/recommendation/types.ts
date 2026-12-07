import type { ClothingCategory, ClothingItem, ClothingType } from "@/lib/clothing";
import type { DailyForecast } from "@/lib/weather/types";

/**
 * Placeholder inside an outfit reason for the day's feels-like temperature.
 * The engine works in Celsius, so views swap this for the reader's unit.
 */
export const FEELS_TEMPERATURE_TOKEN = "{feels}";

export type ItemProfile = {
  item: ClothingItem;
  warmth: number;
  rain: number;
  wind: number;
  breathability: number;
  cues: string[];
};

export type OutfitItem = {
  id: string;
  name: string;
  type: ClothingType;
  category: ClothingCategory;
  cues: string[];
};

export type OutfitLabel =
  | "Best match"
  | "Lighter option"
  | "Warmer option"
  | "Another option";

export type Outfit = {
  id: string;
  label: OutfitLabel;
  items: OutfitItem[];
  reasons: string[];
  warnings: string[];
  missing: string[];
  warmth: number;
  score: number;
  /** Feels-like temperature the reasons describe, in Celsius. */
  feelsC: number;
};

export type DayRecommendation = {
  day: DailyForecast;
  outfits: Outfit[];
  summary: string;
  warnings: string[];
};

export type RecommendationResult = {
  days: DayRecommendation[];
  wardrobeCount: number;
};
