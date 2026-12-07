import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireSession: vi.fn(),
  setCookie: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock("@/lib/session", () => ({ requireSession: mocks.requireSession }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ set: mocks.setCookie }),
}));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));

import { setTemperatureUnit } from "./preferences";

function formData(values: Record<string, string>) {
  const form = new FormData();

  for (const [key, value] of Object.entries(values)) {
    form.append(key, value);
  }

  return form;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireSession.mockResolvedValue({ user: { id: "user-1" } });
});

describe("setTemperatureUnit", () => {
  it("stores Fahrenheit in the preference cookie and refreshes the views", async () => {
    await setTemperatureUnit(formData({ unit: "f" }));

    expect(mocks.setCookie).toHaveBeenCalledWith("temperature-unit", "f", {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/settings");
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/forecast");
  });

  it("falls back to Celsius for an unrecognized value", async () => {
    await setTemperatureUnit(formData({ unit: "kelvin" }));

    expect(mocks.setCookie).toHaveBeenCalledWith(
      "temperature-unit",
      "c",
      expect.any(Object),
    );
  });

  it("does not set a cookie without a session", async () => {
    mocks.requireSession.mockRejectedValueOnce(new Error("NEXT_REDIRECT"));

    await expect(setTemperatureUnit(formData({ unit: "f" }))).rejects.toThrow(
      "NEXT_REDIRECT",
    );
    expect(mocks.setCookie).not.toHaveBeenCalled();
  });
});
