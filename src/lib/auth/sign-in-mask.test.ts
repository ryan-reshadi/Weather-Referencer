import { describe, expect, it } from "vitest";
import { maskUnverifiedSignIn } from "./sign-in-mask";

const PATH = "/api/auth/sign-in/email";

function json(body: unknown, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("maskUnverifiedSignIn", () => {
  it("rewrites the unverified reply to the wrong-password reply", async () => {
    const response = await maskUnverifiedSignIn(
      PATH,
      json({ message: "Email not verified", code: "EMAIL_NOT_VERIFIED" }, 403),
    );

    expect(response.status).toBe(401);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    await expect(response.json()).resolves.toEqual({
      message: "Invalid email or password",
      code: "INVALID_EMAIL_OR_PASSWORD",
    });
  });

  it("leaves a wrong password untouched", async () => {
    const original = json(
      { message: "Invalid email or password", code: "INVALID_EMAIL_OR_PASSWORD" },
      401,
    );
    const response = await maskUnverifiedSignIn(PATH, original);

    expect(response).toBe(original);
  });

  it("leaves another forbidden reply untouched", async () => {
    const original = json({ message: "Banned", code: "BANNED" }, 403);

    expect(await maskUnverifiedSignIn(PATH, original)).toBe(original);
  });

  it("ignores other auth paths", async () => {
    const original = json(
      { message: "Email not verified", code: "EMAIL_NOT_VERIFIED" },
      403,
    );

    expect(await maskUnverifiedSignIn("/api/auth/sign-up/email", original)).toBe(
      original,
    );
  });

  it("ignores a response that is not JSON", async () => {
    const original = new Response("not json", { status: 403 });

    expect(await maskUnverifiedSignIn(PATH, original)).toBe(original);
  });
});
