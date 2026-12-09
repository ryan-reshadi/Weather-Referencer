import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  listUserAccounts: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ cookie: "session=abc" }),
}));
vi.mock("@/lib/auth", () => ({
  auth: { api: { listUserAccounts: mocks.listUserAccounts } },
}));

import { getLinkedProviderIds } from "./accounts";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("getLinkedProviderIds", () => {
  it("returns the provider ids linked to the session user", async () => {
    mocks.listUserAccounts.mockResolvedValue([
      { providerId: "credential" },
      { providerId: "google" },
    ]);

    await expect(getLinkedProviderIds()).resolves.toEqual([
      "credential",
      "google",
    ]);
    expect(mocks.listUserAccounts).toHaveBeenCalledWith({
      headers: expect.any(Headers),
    });
  });

  it("reads as no links when the lookup fails", async () => {
    mocks.listUserAccounts.mockRejectedValueOnce(new Error("db down"));

    await expect(getLinkedProviderIds()).resolves.toEqual([]);
  });
});
