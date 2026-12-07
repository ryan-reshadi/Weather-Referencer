import { describe, expect, it } from "vitest";
import { DEFAULT_CALLBACK_PATH, safeCallbackPath } from "./routing";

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
});
