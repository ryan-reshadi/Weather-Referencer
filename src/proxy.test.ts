import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { config, proxy } from "./proxy";

function request(path: string, cookie?: string) {
  return new NextRequest(`https://weather.test${path}`, {
    headers: cookie ? { cookie } : undefined,
  });
}

describe("proxy", () => {
  it("redirects unauthenticated wardrobe visits to sign in", () => {
    const response = proxy(request("/wardrobe"));

    expect(response.status).toBe(307);
    expect(response.headers.get("x-middleware-next")).toBeNull();

    const location = new URL(response.headers.get("location")!);
    expect(location.pathname).toBe("/");
    expect(location.searchParams.get("next")).toBe("/wardrobe");
  });

  it("preserves the full forecast query when redirecting to sign in", () => {
    const response = proxy(
      request("/forecast?lat=40.6501&lon=-73.94958&label=Brooklyn%2C+NY"),
    );

    const location = new URL(response.headers.get("location")!);
    expect(location.searchParams.get("next")).toBe(
      "/forecast?lat=40.6501&lon=-73.94958&label=Brooklyn%2C+NY",
    );
  });

  it("allows requests carrying a session cookie through", () => {
    const response = proxy(
      request("/forecast?lat=40.6501&lon=-73.94958", "better-auth.session_token=token"),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("x-middleware-next")).toBe("1");
    expect(response.headers.get("location")).toBeNull();
  });

  it("keeps both authenticated pages in the matcher", () => {
    expect(config.matcher).toEqual(["/forecast/:path*", "/wardrobe/:path*"]);
  });
});
