import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type MailCallback = (
  data: {
    user: { email: string; name?: string | null };
    url: string;
    token?: string;
  },
  request?: Request,
) => Promise<void>;

type AuthConfig = {
  socialProviders?: Record<string, unknown>;
  emailAndPassword?: {
    enabled?: boolean;
    requireEmailVerification?: boolean;
    autoSignIn?: boolean;
    minPasswordLength?: number;
    sendResetPassword?: MailCallback;
    resetPasswordTokenExpiresIn?: number;
  };
  emailVerification?: {
    sendVerificationEmail?: MailCallback;
    sendOnSignUp?: boolean;
    sendOnSignIn?: boolean;
    autoSignInAfterVerification?: boolean;
    expiresIn?: number;
  };
  baseURL?: {
    allowedHosts?: string[];
    protocol?: string;
    fallback?: string;
  };
  account?: {
    accountLinking?: {
      enabled?: boolean;
      disableImplicitLinking?: boolean;
      requireLocalEmailVerified?: boolean;
    };
  };
  onAPIError?: { errorURL?: string };
  advanced?: { trustedProxyHeaders?: boolean };
  session?: { cookieCache?: { enabled?: boolean; maxAge?: number } };
  rateLimit?: {
    enabled?: boolean;
    customStorage?: { consume?: unknown };
  };
  plugins?: unknown[];
};

const mocks = vi.hoisted(() => ({
  betterAuth: vi.fn((config: AuthConfig) => config),
  drizzleAdapter: vi.fn(() => ({ adapter: "drizzle" })),
  nextCookies: vi.fn(() => ({ plugin: "next-cookies" })),
  db: { connection: "db" },
  sendVerificationMail: vi.fn(),
  sendPasswordResetMail: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("better-auth", () => ({ betterAuth: mocks.betterAuth }));
vi.mock("better-auth/adapters/drizzle", () => ({
  drizzleAdapter: mocks.drizzleAdapter,
}));
vi.mock("better-auth/next-js", () => ({ nextCookies: mocks.nextCookies }));
vi.mock("@/lib/db", () => ({ db: mocks.db }));
vi.mock("@/lib/rate-limit", () => ({
  createRateLimitStorage: () => ({ consume: vi.fn() }),
}));
vi.mock("@/lib/email/auth-mail", () => ({
  sendVerificationMail: mocks.sendVerificationMail,
  sendPasswordResetMail: mocks.sendPasswordResetMail,
}));

const DEPLOYED_HOSTS = [
  "weather-referencer.vercel.app",
  "weather-referencer-git-main-ryan-reshadis-projects.vercel.app",
];
const LOCAL_HOSTS = ["localhost:3000", "127.0.0.1:3000"];

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.stubEnv("GOOGLE_CLIENT_ID", "");
  vi.stubEnv("GOOGLE_CLIENT_SECRET", "");
  vi.stubEnv("BETTER_AUTH_URL", "https://weather.test");
  vi.stubEnv("RESEND_API_KEY", "");
  vi.stubEnv("EMAIL_FROM", "");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

async function loadAuth() {
  return import("./auth");
}

function configOf() {
  return mocks.betterAuth.mock.calls[0]?.[0];
}

describe("auth configuration", () => {
  it("leaves Google disabled when both credentials are missing", async () => {
    const { googleConfigured } = await loadAuth();

    expect(googleConfigured).toBe(false);
    expect(configOf()).toMatchObject({
      socialProviders: {},
      emailAndPassword: {
        enabled: true,
        requireEmailVerification: false,
        autoSignIn: false,
        minPasswordLength: 8,
      },
    });
  });

  it("leaves Google disabled when only the client id is present", async () => {
    vi.stubEnv("GOOGLE_CLIENT_ID", "client-id");

    const { googleConfigured } = await loadAuth();

    expect(googleConfigured).toBe(false);
    expect(configOf()).toMatchObject({ socialProviders: {} });
  });

  it("enables Google only when both credentials are present", async () => {
    vi.stubEnv("GOOGLE_CLIENT_ID", "client-id");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "client-secret");

    const { googleConfigured } = await loadAuth();
    const config = configOf();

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

      expect(configOf()?.baseURL).toEqual({
        allowedHosts: [...LOCAL_HOSTS, ...DEPLOYED_HOSTS],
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

    expect(configOf()?.baseURL).toEqual({
      allowedHosts: [...LOCAL_HOSTS, ...DEPLOYED_HOSTS, "weather.test"],
      protocol: "auto",
      fallback: "https://weather.test",
    });
  });

  it("ignores an unparsable configured origin when listing hosts", async () => {
    vi.stubEnv("BETTER_AUTH_URL", "not a url");

    await loadAuth();

    expect(configOf()?.baseURL?.allowedHosts).toEqual([
      ...LOCAL_HOSTS,
      ...DEPLOYED_HOSTS,
    ]);
  });

  it("does not trust loopback hosts in a production deployment", async () => {
    vi.stubEnv("NODE_ENV", "production");

    await loadAuth();

    expect(configOf()?.baseURL?.allowedHosts).toEqual([
      ...DEPLOYED_HOSTS,
      "weather.test",
    ]);
  });

  it("does not reintroduce a loopback host through the production fallback", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.unstubAllEnvs();
    vi.stubEnv("NODE_ENV", "production");
    delete process.env.BETTER_AUTH_URL;

    await loadAuth();

    expect(configOf()?.baseURL?.allowedHosts).toEqual([...DEPLOYED_HOSTS]);
    expect(configOf()?.baseURL?.fallback).toBe("http://localhost:3000");
  });

  it("configures the shared database adapter, cookie cache, and per-request base URL", async () => {
    vi.stubEnv("GOOGLE_CLIENT_ID", "client-id");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "client-secret");

    await loadAuth();
    const config = configOf();

    expect(mocks.drizzleAdapter).toHaveBeenCalledWith(
      mocks.db,
      expect.objectContaining({ provider: "pg" }),
    );
    expect(config).toMatchObject({
      emailAndPassword: {
        enabled: true,
        requireEmailVerification: false,
        autoSignIn: false,
        minPasswordLength: 8,
      },
      account: {
        accountLinking: { enabled: true, disableImplicitLinking: true },
      },
      session: { cookieCache: { enabled: true, maxAge: 60 } },
      onAPIError: { errorURL: "/" },
      baseURL: {
        allowedHosts: [...LOCAL_HOSTS, ...DEPLOYED_HOSTS, "weather.test"],
        protocol: "auto",
        fallback: "https://weather.test",
      },
      advanced: { trustedProxyHeaders: true },
      rateLimit: { enabled: true },
      plugins: [{ plugin: "next-cookies" }],
    });
    expect(config?.rateLimit?.customStorage).toHaveProperty("consume");
    expect(mocks.nextCookies).toHaveBeenCalledTimes(1);
  });

  it("never links an OAuth identity into an unverified local account", async () => {
    vi.stubEnv("GOOGLE_CLIENT_ID", "client-id");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "client-secret");

    await loadAuth();
    const linking = configOf()?.account?.accountLinking;

    // The pre-hijack sequence: register a victim's address with a password, then
    // wait for them to use Google. Implicit linking must stay off, and the
    // library's own guard (requireLocalEmailVerified, default true) must not be
    // switched off either.
    expect(linking?.disableImplicitLinking).toBe(true);
    expect(linking).not.toHaveProperty("requireLocalEmailVerified");
  });

  it("does not start a session on sign-up", async () => {
    await loadAuth();

    // A session here would tell a duplicate address apart from a new one.
    expect(configOf()?.emailAndPassword?.autoSignIn).toBe(false);
  });

  it("keeps verification off until the mailer is configured", async () => {
    const { emailEnabled } = await loadAuth();
    const config = configOf();

    expect(emailEnabled).toBe(false);
    expect(config?.emailAndPassword?.requireEmailVerification).toBe(false);
    expect(config?.emailVerification).toBeUndefined();
    expect(config?.emailAndPassword).not.toHaveProperty("sendResetPassword");
  });

  it("turns verification and reset on when the mailer is configured", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test");
    vi.stubEnv("EMAIL_FROM", "no-reply@weather.test");

    const { emailEnabled } = await loadAuth();
    const config = configOf();

    expect(emailEnabled).toBe(true);
    expect(config?.emailAndPassword).toMatchObject({
      requireEmailVerification: true,
      resetPasswordTokenExpiresIn: 3_600,
    });
    expect(config?.emailVerification).toMatchObject({
      sendOnSignUp: true,
      sendOnSignIn: true,
      autoSignInAfterVerification: true,
      expiresIn: 3_600,
    });

    const user = { email: "owner@example.com", name: "Owner" };

    await config?.emailVerification?.sendVerificationEmail?.({
      user,
      url: "https://weather.test/verify?token=t",
      token: "t",
    });
    await config?.emailAndPassword?.sendResetPassword?.({
      user,
      url: "https://weather.test/reset?token=t",
      token: "t",
    });

    expect(mocks.sendVerificationMail).toHaveBeenCalledWith({
      user,
      url: "https://weather.test/verify?token=t",
    });
    expect(mocks.sendPasswordResetMail).toHaveBeenCalledWith({
      user,
      url: "https://weather.test/reset?token=t",
    });
  });
});
