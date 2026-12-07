import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  headers: vi.fn(),
  redirect: vi.fn(() => {
    throw new Error("NEXT_REDIRECT");
  }),
}));

const requestCache = vi.hoisted(() => {
  const state = { inRender: false, generation: 0 };

  function cache<TArgs extends unknown[], TResult>(
    read: (...args: TArgs) => TResult,
  ) {
    let generation = -1;
    let cached = false;
    let value: TResult;

    return (...args: TArgs): TResult => {
      if (!state.inRender) return read(...args);
      if (!cached || generation !== state.generation) {
        generation = state.generation;
        cached = true;
        value = read(...args);
      }
      return value;
    };
  }

  return { state, cache };
});

// React's server build shares cache() calls for one render and passes through
// outside one; the default client build used by Vitest has no request store.
vi.mock("react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react")>()),
  cache: requestCache.cache,
}));
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: mocks.headers }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/lib/auth", () => ({
  auth: { api: { getSession: mocks.getSession } },
}));

import {
  getSession,
  getSessionFromRequest,
  requireSession,
} from "./session";

const SESSION = {
  session: { id: "session-1" },
  user: { id: "user-1", email: "person@example.com" },
};

beforeEach(() => {
  vi.clearAllMocks();
  requestCache.state.inRender = false;
  requestCache.state.generation += 1;
  mocks.headers.mockResolvedValue(new Headers({ cookie: "session=1" }));
  mocks.getSession.mockResolvedValue(SESSION);
});

describe("getSession", () => {
  it("reads the session from the incoming request headers", async () => {
    await expect(getSession()).resolves.toEqual(SESSION);

    expect(mocks.getSession).toHaveBeenCalledWith({
      headers: expect.any(Headers),
    });
  });

  it("reads a session from an explicit request", async () => {
    const request = new Request("https://weather.test/api/locations");

    await expect(getSessionFromRequest(request)).resolves.toEqual(SESSION);

    expect(mocks.getSession).toHaveBeenCalledWith({ headers: request.headers });
  });
});

describe("session scope", () => {
  it("resolves the session once when two callers ask in the same render", async () => {
    requestCache.state.inRender = true;

    const [fromLayout, fromPage] = await Promise.all([
      getSession(),
      requireSession(),
    ]);

    expect(fromLayout).toEqual(SESSION);
    expect(fromPage).toEqual(SESSION);
    expect(mocks.getSession).toHaveBeenCalledTimes(1);
    expect(mocks.headers).toHaveBeenCalledTimes(1);
    expect(mocks.redirect).not.toHaveBeenCalled();
  });

  it("resolves each call outside a render", async () => {
    await expect(getSession()).resolves.toEqual(SESSION);
    await expect(requireSession()).resolves.toEqual(SESSION);

    expect(mocks.getSession).toHaveBeenCalledTimes(2);
    expect(mocks.headers).toHaveBeenCalledTimes(2);
  });
});

describe("requireSession", () => {
  it("returns a valid session", async () => {
    await expect(requireSession()).resolves.toEqual(SESSION);
    expect(mocks.redirect).not.toHaveBeenCalled();
  });

  it("redirects to the landing page when no session exists", async () => {
    mocks.getSession.mockResolvedValueOnce(null);

    await expect(requireSession()).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.redirect).toHaveBeenCalledWith("/");
  });

  it("keeps the requested page when an expired session fails the gate", async () => {
    mocks.getSession.mockResolvedValueOnce(null);
    mocks.headers.mockResolvedValue(
      new Headers({
        cookie: "session=1",
        "x-pathname": "/wardrobe?tab=all",
      }),
    );

    await expect(requireSession()).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.redirect).toHaveBeenCalledWith("/?next=%2Fwardrobe%3Ftab%3Dall");
  });
});
