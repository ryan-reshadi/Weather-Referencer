import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireSession: vi.fn(),
}));

vi.mock("@/lib/session", () => ({ requireSession: mocks.requireSession }));

import ProfilePage from "./page";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireSession.mockResolvedValue({
    user: { id: "user-1", name: "Ada Lovelace", email: "ada@example.com" },
  });
});

describe("ProfilePage", () => {
  it("shows the signed-in account and its destinations", async () => {
    const html = renderToStaticMarkup(await ProfilePage());

    expect(html).toContain("Profile");
    expect(html).toContain("Ada Lovelace");
    expect(html).toContain("ada@example.com");
    expect(html).toContain("AL");
    expect(html).toContain('href="/settings"');
    expect(html).toContain('href="/wardrobe"');
  });

  it("does not render without a session", async () => {
    mocks.requireSession.mockRejectedValueOnce(new Error("NEXT_REDIRECT"));

    await expect(ProfilePage()).rejects.toThrow("NEXT_REDIRECT");
  });
});
