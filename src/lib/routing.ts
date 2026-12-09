export const DEFAULT_CALLBACK_PATH = "/forecast";

/**
 * Separators that must never appear in a post-sign-in path, even encoded.
 * Browsers decode `%2f` and `%5c` before the server sees the path, so a value
 * that still carries them is a deliberate attempt to smuggle a second origin.
 */
const ENCODED_SEPARATOR = /%(2f|5c)/i;
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/;

/** Slash look-alikes a browser or proxy could fold into a real separator. */
const LOOKALIKE_SLASHES = /[\u2044\u2215\u29f8\uff0f\uff3c]/;

/**
 * A path the app may send a visitor to after sign-in. The guarantee is that the
 * result is a single-origin absolute path: it starts with exactly one `/` and
 * carries no backslash or control character, so no consumer can resolve it to
 * another host. A value that only looks encoded is harmless because it never
 * changes that prefix, but it is rejected anyway so the filter means what its
 * name says. The value is capped so it cannot become an oversized URL.
 */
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

  if (
    ENCODED_SEPARATOR.test(value) ||
    CONTROL_CHARACTERS.test(value) ||
    LOOKALIKE_SLASHES.test(value)
  ) {
    return DEFAULT_CALLBACK_PATH;
  }

  return value.slice(0, 500);
}

export function signInPath(value?: string | null) {
  return `/?next=${encodeURIComponent(safeCallbackPath(value))}`;
}
