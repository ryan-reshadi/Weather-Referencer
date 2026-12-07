import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type AuthConfig = {
  socialProviders?: Record<string, unknown>;
  emailAndPassword?: {
    enabled?: boolean;
    requireEmailVerification?: boolean;
    autoSignIn?: boolean;
    minPasswordLength?: number;
  };
  baseURL?: {
    allowedHosts?: string[];
    protocol?: string;
    fallback?: string;
  };
  account?: {
    accountLinking?: {
      enabled?: boolean;
      requireLocalEmailVerified?: boolean;
    };
  };
  advanced?: { trustedProxyHeaders?: boolean };
  session?: { cookieCache?: { enabled?: boolean; maxAge?: number } };
  plugins?: unknown[];
};

const mocks = vi.hoisted(() => ({
  betterAuth: vi.fn((config: AuthConfig) => config),
  drizzleAdapter: vi.fn(() => ({ adapter: "drizzle" })),
  nextCookies: vi.fn(() => ({ plugin: "next-cookies" })),
  db: { connection: "db" },
}));

vi.mock("server-only", () => ({}));
vi.mock("better-auth", () => ({ betterAuth: mocks.betterAuth }));
vi.mock("better-auth/adapters/drizzle", () => ({
  drizzleAdapter: mocks.drizzleAdapter,
}));
vi.mock("better-auth/next-js", () => ({ nextCookies: mocks.nextCookies }));
vi.mock("@/lib/db", () => ({ db: mocks.db }));

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.stubEnv("GOOGLE_CLIENT_ID", "");
  vi.stubEnv("GOOGLE_CLIENT_SECRET", "");
  vi.stubEnv("BETTER_AUTH_URL", "https://weather.test");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

async function loadAuth() {
  return import("./auth");
}

describe("auth configuration", () => {
  it("leaves Google disabled when both credentials are missing", async () => {
    const { googleConfigured } = await loadAuth();

    expect(googleConfigured).toBe(false);
    expect(mocks.betterAuth.mock.calls[0]?.[0]).toMatchObject({
      socialProviders: {},
      emailAndPassword: {
        enabled: true,
        requireEmailVerification: false,
        autoSignIn: true,
        minPasswordLength: 8,
      },
    });
  });

  it("leaves Google disabled when only the client id is present", async () => {
    vi.stubEnv("GOOGLE_CLIENT_ID", "client-id");

    const { googleConfigured } = await loadAuth();

    expect(googleConfigured).toBe(false);
    expect(mocks.betterAuth.mock.calls[0]?.[0]).toMatchObject({
      socialProviders: {},
    });
  });

  it("enables Google only when both credentials are present", async () => {
    vi.stubEnv("GOOGLE_CLIENT_ID", "client-id");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "client-secret");

    const { googleConfigured } = await loadAuth();
    const config = mocks.betterAuth.mock.calls[0]?.[0];

    expect(googleConfigured).toBe(true);
    expect(config?.socialProviders).toEqual({
      google: {
        clientId: "client-id",
        clientSecret: "client-secret",
      },
    });
  });

  it("falls back to the local origin when BETTER_AUTH_URL is unset", async () => {
    const previous = process.env.BETTER_AUTH_URL;
    vi.unstubAllEnvs();
    delete process.env.BETTER_AUTH_URL;

    try {
      await loadAuth();
      const config = mocks.betterAuth.mock.calls[0]?.[0];

      expect(config?.baseURL).toEqual({
        allowedHosts: [
          "localhost:3000",
          "127.0.0.1:3000",
          "weather-referencer.vercel.app",
          "weather-referencer-git-main-ryan-reshadis-projects.vercel.app",
        ],
        protocol: "auto",
        fallback: "http://localhost:3000",
      });
    } finally {
      if (previous === undefined) {
        delete process.env.BETTER_AUTH_URL;
      } else {
        process.env.BETTER_AUTH_URL = previous;
      }
    }
  });

  it("normalizes the configured origin and allows it alongside the app hosts", async () => {
    vi.stubEnv("BETTER_AUTH_URL", "  https://weather.test/  ");

    await loadAuth();
    const config = mocks.betterAuth.mock.calls[0]?.[0];

    expect(config?.baseURL).toEqual({
      allowedHosts: [
        "localhost:3000",
        "127.0.0.1:3000",
        "weather-referencer.vercel.app",
        "weather-referencer-git-main-ryan-reshadis-projects.vercel.app",
        "weather.test",
      ],
      protocol: "auto",
      fallback: "https://weather.test",
    });
  });

  it("ignores an unparsable configured origin when listing hosts", async () => {
    vi.stubEnv("BETTER_AUTH_URL", "not a url");

    await loadAuth();
    const config = mocks.betterAuth.mock.calls[0]?.[0];

    expect(config?.baseURL?.allowedHosts).toEqual([
      "localhost:3000",
      "127.0.0.1:3000",
      "weather-referencer.vercel.app",
      "weather-referencer-git-main-ryan-reshadis-projects.vercel.app",
    ]);
  });

  it("configures the shared database adapter, cookie cache, and per-request base URL", async () => {
    vi.stubEnv("GOOGLE_CLIENT_ID", "client-id");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "client-secret");

    await loadAuth();
    const config = mocks.betterAuth.mock.calls[0]?.[0];

    expect(mocks.drizzleAdapter).toHaveBeenCalledWith(
      mocks.db,
      expect.objectContaining({ provider: "pg" }),
    );
    expect(config).toMatchObject({
      emailAndPassword: {
        enabled: true,
        requireEmailVerification: false,
        autoSignIn: true,
        minPasswordLength: 8,
      },
      account: {
        accountLinking: { enabled: true, requireLocalEmailVerified: false },
      },
      session: { cookieCache: { enabled: true, maxAge: 300 } },
      baseURL: {
        allowedHosts: [
          "localhost:3000",
          "127.0.0.1:3000",
          "weather-referencer.vercel.app",
          "weather-referencer-git-main-ryan-reshadis-projects.vercel.app",
          "weather.test",
        ],
        protocol: "auto",
        fallback: "https://weather.test",
      },
      advanced: { trustedProxyHeaders: true },
      plugins: [{ plugin: "next-cookies" }],
    });
    expect(mocks.nextCookies).toHaveBeenCalledTimes(1);
  });
});
