import { describe, expect, it } from "vitest";
import { DEFAULT_CALLBACK_PATH, safeCallbackPath, signInPath } from "./routing";

describe("safeCallbackPath", () => {
  it("keeps internal paths and their query strings", () => {
    expect(safeCallbackPath("/wardrobe")).toBe("/wardrobe");
    expect(safeCallbackPath("/forecast?lat=40.6&lon=-73.9")).toBe(
      "/forecast?lat=40.6&lon=-73.9",
    );
  });

  it("rejects external, protocol-relative, backslash, and root paths", () => {
    expect(safeCallbackPath("https://example.com")).toBe(DEFAULT_CALLBACK_PATH);
    expect(safeCallbackPath("//example.com")).toBe(DEFAULT_CALLBACK_PATH);
    expect(safeCallbackPath("/\\example.com")).toBe(DEFAULT_CALLBACK_PATH);
    expect(safeCallbackPath("/")).toBe(DEFAULT_CALLBACK_PATH);
    expect(safeCallbackPath(undefined)).toBe(DEFAULT_CALLBACK_PATH);
  });

  it("caps long paths", () => {
    expect(safeCallbackPath(`/${"a".repeat(600)}`)).toHaveLength(500);
  });

  it.each([
    ["an encoded slash", "/%2f%2fevil.com"],
    ["an uppercase encoded slash", "/%2F%2Fevil.com"],
    ["an encoded backslash", "/%5cevil.com"],
    ["a tab", "/forecast\t/evil"],
    ["a newline", "/forecast\nLocation: https://evil.com"],
    ["a fullwidth solidus", "/\uff0f\uff0fevil.com"],
    ["a division slash", "/\u2215\u2215evil.com"],
  ])("rejects %s", (_case, value) => {
    expect(safeCallbackPath(value)).toBe(DEFAULT_CALLBACK_PATH);
  });
});

describe("signInPath", () => {
  it("encodes the destination so the landing page reads it back intact", () => {
    expect(signInPath("/wardrobe?tab=all")).toBe(
      "/?next=%2Fwardrobe%3Ftab%3Dall",
    );
  });

  it("falls back to the default destination for unsafe or missing values", () => {
    expect(signInPath("https://example.com")).toBe("/?next=%2Fforecast");
    expect(signInPath(undefined)).toBe("/?next=%2Fforecast");
  });
});
