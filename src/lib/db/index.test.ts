import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const sql = { query: vi.fn() };
  const database = { client: "drizzle" };

  return {
    sql,
    database,
    neon: vi.fn(() => sql),
    drizzle: vi.fn(() => database),
  };
});

vi.mock("server-only", () => ({}));
vi.mock("@neondatabase/serverless", () => ({ neon: mocks.neon }));
vi.mock("drizzle-orm/neon-http", () => ({ drizzle: mocks.drizzle }));

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.stubEnv("DATABASE_URL", "");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("db", () => {
  it("refuses to initialize without DATABASE_URL", async () => {
    await expect(import("./index")).rejects.toThrow(
      "DATABASE_URL is not configured.",
    );
    expect(mocks.neon).not.toHaveBeenCalled();
  });

  it("creates the Neon client and Drizzle database with the schema", async () => {
    vi.stubEnv("DATABASE_URL", "postgres://user:pass@example.test/app");

    const { db } = await import("./index");

    expect(mocks.neon).toHaveBeenCalledWith(
      "postgres://user:pass@example.test/app",
    );
    expect(mocks.drizzle).toHaveBeenCalledWith(
      mocks.sql,
      expect.objectContaining({ schema: expect.any(Object) }),
    );
    expect(db).toBe(mocks.database);
  });
});
