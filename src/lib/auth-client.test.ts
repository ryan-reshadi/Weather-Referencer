import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createAuthClient: vi.fn(() => ({ client: true })),
}));

vi.mock("better-auth/react", () => ({
  createAuthClient: mocks.createAuthClient,
}));

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
});

describe("authClient", () => {
  it("creates the browser client from the Better Auth factory", async () => {
    const { authClient } = await import("./auth-client");

    expect(mocks.createAuthClient).toHaveBeenCalledTimes(1);
    expect(authClient).toEqual({ client: true });
  });
});
