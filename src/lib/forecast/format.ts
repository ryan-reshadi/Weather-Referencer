export type TemperatureUnit = "c" | "f";

const WEEKDAY_SHORT = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  timeZone: "UTC",
});

const WEEKDAY_LONG = new Intl.DateTimeFormat("en-US", {
  weekday: "long",
  timeZone: "UTC",
});

const CALENDAR_DATE = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

const LONG_DATE = new Intl.DateTimeFormat("en-US", {
  weekday: "long",
  month: "long",
  day: "numeric",
  timeZone: "UTC",
});

function dateValue(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day, 12));
}

export function weekday(date: string, long = false) {
  return (long ? WEEKDAY_LONG : WEEKDAY_SHORT).format(dateValue(date));
}

export function calendarDate(date: string) {
  return CALENDAR_DATE.format(dateValue(date));
}

export function longDate(date: string) {
  return LONG_DATE.format(dateValue(date));
}

export function temperature(celsius: number, unit: TemperatureUnit) {
  return unit === "c" ? Math.round(celsius) : Math.round((celsius * 9) / 5 + 32);
}

export function uvLabel(value: number) {
  if (value >= 8) return "Very high";
  if (value >= 6) return "High";
  if (value >= 3) return "Moderate";
  return "Low";
}
