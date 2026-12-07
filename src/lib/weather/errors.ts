export class WeatherError extends Error {
  constructor(
    message: string,
    readonly code: "upstream" | "invalid" | "empty" = "upstream",
  ) {
    super(message);
    this.name = "WeatherError";
  }
}

export function weatherErrorMessage(error: unknown) {
  return error instanceof WeatherError
    ? error.message
    : "The forecast could not be loaded right now.";
}
