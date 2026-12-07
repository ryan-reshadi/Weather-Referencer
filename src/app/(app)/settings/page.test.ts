import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireSession: vi.fn(),
  getCookie: vi.fn(),
}));

vi.mock("@/lib/session", () => ({ requireSession: mocks.requireSession }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: mocks.getCookie }),
}));
vi.mock("@/lib/actions/preferences", () => ({
  setTemperatureUnit: vi.fn(),
}));

import SettingsPage from "./page";

function checkedValue(html: string) {
  for (const value of ["c", "f"]) {
    const input = html.match(
      new RegExp(`<input[^>]*value="${value}"[^>]*>`),
    )?.[0];

    if (input?.includes("checked")) return value;
  }

  return null;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireSession.mockResolvedValue({ user: { id: "user-1" } });
  mocks.getCookie.mockReturnValue(undefined);
});

describe("SettingsPage", () => {
  it("defaults to Celsius when no preference is saved", async () => {
    const html = renderToStaticMarkup(await SettingsPage());

    expect(checkedValue(html)).toBe("c");
    expect(html).toContain("Default temperature unit");
    expect(html).toContain("Save preference");
  });

  it("marks the saved Fahrenheit preference as checked", async () => {
    mocks.getCookie.mockReturnValue({ value: "f" });

    const html = renderToStaticMarkup(await SettingsPage());

    expect(mocks.getCookie).toHaveBeenCalledWith("temperature-unit");
    expect(checkedValue(html)).toBe("f");
  });

  it("ignores an unknown saved value", async () => {
    mocks.getCookie.mockReturnValue({ value: "kelvin" });

    expect(checkedValue(renderToStaticMarkup(await SettingsPage()))).toBe("c");
  });

  it("does not read preferences without a session", async () => {
    mocks.requireSession.mockRejectedValueOnce(new Error("NEXT_REDIRECT"));

    await expect(SettingsPage()).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.getCookie).not.toHaveBeenCalled();
  });
});
