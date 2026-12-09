import { describe, expect, it } from "vitest";
import { SECURITY_HEADERS } from "./security-headers";

function header(key: string) {
  return SECURITY_HEADERS.find((entry) => entry.key === key)?.value;
}

describe("SECURITY_HEADERS", () => {
  it("refuses to be framed", () => {
    expect(header("X-Frame-Options")).toBe("DENY");
    expect(header("Content-Security-Policy")).toContain("frame-ancestors 'none'");
  });

  it("blocks plugin content and foreign form targets", () => {
    const csp = header("Content-Security-Policy") ?? "";

    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'self'");
    expect(csp).toContain("form-action 'self'");
  });

  it("stops MIME sniffing and referrer leakage", () => {
    expect(header("X-Content-Type-Options")).toBe("nosniff");
    expect(header("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
  });

  it("turns off device permissions the app never asks for", () => {
    const policy = header("Permissions-Policy") ?? "";

    for (const feature of ["camera", "microphone", "geolocation", "payment"]) {
      expect(policy).toContain(`${feature}=()`);
    }
  });

  it("does not ship an allowlist-based script policy that would break Next", () => {
    expect(header("Content-Security-Policy")).not.toContain("script-src");
    expect(header("Content-Security-Policy")).not.toContain("default-src");
  });
});
