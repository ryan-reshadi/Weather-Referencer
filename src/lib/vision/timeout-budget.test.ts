import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { PROVIDER_TIMEOUT_MS } from "./garment";
import { CLIENT_TIMEOUT_MS } from "./photo-client";

const ROUTE = "src/app/api/wardrobe/analyze/route.ts";

/**
 * `maxDuration` has to stay a literal for Next to read it at build time, so the
 * ordering is checked against the route source rather than an import.
 */
async function declaredMaxDuration() {
  const source = await readFile(ROUTE, "utf8");
  const match = source.match(/export const maxDuration = (\d+);/);

  if (!match) {
    throw new Error("The analyze route does not declare maxDuration as a literal.");
  }

  return Number(match[1]) * 1000;
}

describe("analyze route timeout budget", () => {
  it("declares a maxDuration the platform will accept", async () => {
    // Vercel allows up to 300s on Hobby; anything below a few seconds is a bug.
    await expect(declaredMaxDuration()).resolves.toBeGreaterThanOrEqual(30_000);
    await expect(declaredMaxDuration()).resolves.toBeLessThanOrEqual(300_000);
  });

  it("gives up on the provider before the browser gives up on us", async () => {
    // Server first, so the browser receives our 502 message, not an abort.
    expect(PROVIDER_TIMEOUT_MS).toBeLessThan(CLIENT_TIMEOUT_MS);
  });

  it("keeps the whole exchange inside the platform ceiling", async () => {
    // If the browser waited longer than maxDuration it could outlive the
    // function and show a timeout for a request the platform already killed.
    expect(CLIENT_TIMEOUT_MS).toBeLessThan(await declaredMaxDuration());
  });

  it("leaves room for upload and cold start between the two", async () => {
    expect(CLIENT_TIMEOUT_MS - PROVIDER_TIMEOUT_MS).toBeGreaterThanOrEqual(5_000);
  });
});
