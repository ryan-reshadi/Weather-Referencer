import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const get = vi.fn();
  const post = vi.fn();

  return {
    auth: { service: "auth" },
    get,
    post,
    toNextJsHandler: vi.fn(() => ({ GET: get, POST: post })),
  };
});

vi.mock("better-auth/next-js", () => ({
  toNextJsHandler: mocks.toNextJsHandler,
}));
vi.mock("@/lib/auth", () => ({ auth: mocks.auth }));

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
});

describe("auth route", () => {
  it("exports the GET and POST handlers produced from the auth service", async () => {
    const { GET, POST } = await import("./route");

    expect(mocks.toNextJsHandler).toHaveBeenCalledWith(mocks.auth);
    expect(GET).toBe(mocks.get);
    expect(POST).toBe(mocks.post);
  });
});
