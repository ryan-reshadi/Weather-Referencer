export const DEFAULT_CALLBACK_PATH = "/forecast";

export function safeCallbackPath(value?: string | null) {
  if (
    !value ||
    value === "/" ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.includes("\\")
  ) {
    return DEFAULT_CALLBACK_PATH;
  }

  return value.slice(0, 500);
}

export function signInPath(value?: string | null) {
  return `/?next=${encodeURIComponent(safeCallbackPath(value))}`;
}
