export class WeatherError extends Error {
  constructor(
    message: string,
    readonly code: "upstream" | "invalid" | "empty" = "upstream",
  ) {
    super(message);
    this.name = "WeatherError";
  }
}
