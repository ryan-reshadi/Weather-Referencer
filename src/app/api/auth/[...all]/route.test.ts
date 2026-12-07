import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  GET: vi.fn(),
  POST: vi.fn(),
}));

vi.mock("better-auth/next-js", () => ({
  toNextJsHandler: () => ({ GET: mocks.GET, POST: mocks.POST }),
}));
vi.mock("@/lib/auth", () => ({ auth: {} }));

import { DELETE, GET, PATCH, POST, PUT } from "./route";

function request() {
  return new Request("http://localhost/api/auth/get-session");
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("auth route", () => {
  it("passes a normal response through untouched", async () => {
    const response = Response.json({ session: null });
    mocks.GET.mockResolvedValueOnce(response);

    await expect(GET(request())).resolves.toBe(response);
  });

  it("keeps a 404 that already carries a body", async () => {
    const response = Response.json({ message: "nope" }, { status: 404 });
    mocks.GET.mockResolvedValueOnce(response);

    const result = await GET(request());

    expect(result.status).toBe(404);
    await expect(result.json()).resolves.toEqual({ message: "nope" });
  });

  it("gives an unknown auth path a JSON 404 instead of an empty body", async () => {
    mocks.GET.mockResolvedValueOnce(new Response(null, { status: 404 }));

    const response = await GET(request());

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({ error: "Not found." });
  });

  it("wraps POST the same way", async () => {
    mocks.POST.mockResolvedValueOnce(new Response(null, { status: 404 }));

    const response = await POST(request());

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({ error: "Not found." });
  });

  it.each([PUT, PATCH, DELETE])(
    "answers an unsupported method with a JSON 405",
    (handler) => {
      const response = handler();

      expect(response.status).toBe(405);
      expect(response.headers.get("Allow")).toBe("GET, POST");
      expect(response.headers.get("Content-Type")).toContain("application/json");
    },
  );
});
