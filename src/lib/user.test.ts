import { describe, expect, it } from "vitest";
import { displayNameForUser, initialsForUser } from "./user";

const EMAIL = "person@example.com";

describe("displayNameForUser", () => {
  it("uses a trimmed name when one exists", () => {
    expect(displayNameForUser({ name: "  Ada Lovelace  ", email: EMAIL })).toBe(
      "Ada Lovelace",
    );
  });

  it("falls back to email for missing or whitespace-only names", () => {
    expect(displayNameForUser({ email: EMAIL })).toBe(EMAIL);
    expect(displayNameForUser({ name: "   ", email: EMAIL })).toBe(EMAIL);
  });
});

describe("initialsForUser", () => {
  it("takes the first initial of the first two words", () => {
    expect(initialsForUser({ name: "Ada Lovelace", email: EMAIL })).toBe("AL");
    expect(initialsForUser({ name: "Ada  Lovelace", email: EMAIL })).toBe("AL");
  });

  it("handles a single name and email fallback", () => {
    expect(initialsForUser({ name: "Ada", email: EMAIL })).toBe("A");
    expect(initialsForUser({ email: EMAIL })).toBe("P");
  });

  it("preserves full Unicode code points in initials", () => {
    expect(initialsForUser({ name: "🌟 Star", email: EMAIL })).toBe("🌟S");
  });

  it("returns an empty string when no identity text exists", () => {
    expect(initialsForUser({ name: "", email: "" })).toBe("");
  });
});
