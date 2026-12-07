import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  headers: vi.fn(),
  redirect: vi.fn(() => {
    throw new Error("NEXT_REDIRECT");
  }),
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
