export type WeatherIconKey =
  | "sun"
  | "partly-cloudy"
  | "cloud"
  | "fog"
  | "drizzle"
  | "rain"
  | "snow"
  | "thunder"
  | "sleet";

export type Location = {
  id: number | string;
  name: string;
  admin1?: string;
  country: string;
  countryCode: string;
  latitude: number;
  longitude: number;
  timezone: string;
};

export type DailyForecast = {
  date: string;
  weatherCode: number;
  condition: string;
  icon: WeatherIconKey;
  tempMaxC: number;
  tempMinC: number;
  feelsLikeMaxC: number;
  feelsLikeMinC: number;
  humidityMean: number;
  rainChance: number;
  precipitationMm: number;
  windMaxKmh: number;
  windGustKmh: number;
  uvMax: number;
  timezone: string;
};

export type Forecast = {
  timezone: string;
  days: DailyForecast[];
};
