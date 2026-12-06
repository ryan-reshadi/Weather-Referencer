import type { WeatherIconKey } from "./types";

type Condition = {
  label: string;
  icon: WeatherIconKey;
  rain: boolean;
  snow: boolean;
};

const CONDITIONS: Record<number, Condition> = {
  0: { label: "Clear sky", icon: "sun", rain: false, snow: false },
  1: { label: "Mainly clear", icon: "partly-cloudy", rain: false, snow: false },
  2: { label: "Partly cloudy", icon: "partly-cloudy", rain: false, snow: false },
  3: { label: "Overcast", icon: "cloud", rain: false, snow: false },
  45: { label: "Fog", icon: "fog", rain: false, snow: false },
  48: { label: "Freezing fog", icon: "fog", rain: false, snow: true },
  51: { label: "Light drizzle", icon: "drizzle", rain: true, snow: false },
  53: { label: "Drizzle", icon: "drizzle", rain: true, snow: false },
  55: { label: "Heavy drizzle", icon: "drizzle", rain: true, snow: false },
  56: { label: "Freezing drizzle", icon: "sleet", rain: true, snow: false },
  57: { label: "Freezing drizzle", icon: "sleet", rain: true, snow: false },
  61: { label: "Light rain", icon: "rain", rain: true, snow: false },
  63: { label: "Rain", icon: "rain", rain: true, snow: false },
  65: { label: "Heavy rain", icon: "rain", rain: true, snow: false },
  66: { label: "Freezing rain", icon: "sleet", rain: true, snow: false },
  67: { label: "Freezing rain", icon: "sleet", rain: true, snow: false },
  71: { label: "Light snow", icon: "snow", rain: false, snow: true },
  73: { label: "Snow", icon: "snow", rain: false, snow: true },
  75: { label: "Heavy snow", icon: "snow", rain: false, snow: true },
  77: { label: "Snow grains", icon: "snow", rain: false, snow: true },
  80: { label: "Light showers", icon: "rain", rain: true, snow: false },
  81: { label: "Showers", icon: "rain", rain: true, snow: false },
  82: { label: "Heavy showers", icon: "rain", rain: true, snow: false },
  85: { label: "Snow showers", icon: "snow", rain: false, snow: true },
  86: { label: "Heavy snow showers", icon: "snow", rain: false, snow: true },
  95: { label: "Thunderstorm", icon: "thunder", rain: true, snow: false },
  96: { label: "Storm with hail", icon: "thunder", rain: true, snow: false },
  99: { label: "Storm with hail", icon: "thunder", rain: true, snow: false },
};

const FALLBACK: Condition = {
  label: "Mixed conditions",
  icon: "cloud",
  rain: false,
  snow: false,
};

export function describeWeatherCode(code: number): Condition {
  return CONDITIONS[code] ?? FALLBACK;
}
