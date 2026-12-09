import "server-only";

import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { db } from "@/lib/db";
import * as schema from "@/lib/db/schema";
import { createRateLimitStorage } from "@/lib/rate-limit";

const googleClientId = process.env.GOOGLE_CLIENT_ID;
const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET;
const configuredOrigin = process.env.BETTER_AUTH_URL?.trim().replace(/\/+$/, "");

/**
 * Every host that serves the app. Sign-in has to start and finish on the same
 * host, so Better Auth derives its base URL from each request instead of
 * pinning one origin. Google matches redirect URIs exactly, so each host here
 * also needs its `/api/auth/callback/google` registered on the OAuth client.
 *
 * Loopback hosts are development-only. A deployed app never receives a request
 * for them, so listing them in production only widens the trusted-origin set.
 */
const LOCAL_HOSTS = ["localhost:3000", "127.0.0.1:3000"];
const DEPLOYED_HOSTS = [
  "weather-referencer.vercel.app",
  "weather-referencer-git-main-ryan-reshadis-projects.vercel.app",
];

const appHosts = [
  ...(process.env.NODE_ENV === "production" ? [] : LOCAL_HOSTS),
  ...DEPLOYED_HOSTS,
];

/** Canonical origin, used when a request arrives without a host. */
const fallbackOrigin = configuredOrigin || "http://localhost:3000";

function hostOf(origin: string) {
  try {
    return new URL(origin).host;
  } catch {
    return undefined;
  }
}

const fallbackHost = hostOf(fallbackOrigin);

/**
 * When BETTER_AUTH_URL is missing in production the fallback origin is the
 * development one. Its host must not come back into the trusted list through
 * the fallback path, or the loopback gate above would be for nothing.
 */
const trustedFallbackHost =
  process.env.NODE_ENV === "production" &&
  (fallbackHost === "localhost:3000" || fallbackHost === "127.0.0.1:3000")
    ? undefined
    : fallbackHost;

export const googleConfigured = Boolean(googleClientId && googleClientSecret);

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: "pg",
    schema,
  }),
  socialProviders:
    googleClientId && googleClientSecret
      ? {
          google: {
            clientId: googleClientId,
            clientSecret: googleClientSecret,
          },
        }
      : {},
  emailAndPassword: {
    enabled: true,
    // No mailer is configured, so a verification requirement would lock every
    // new account out. Implicit linking being off below is what stops a
    // pre-registered address from capturing a later Google sign-in.
    requireEmailVerification: false,
    // A taken address now gets the same reply as a new one instead of a 422,
    // and sign-up no longer hands out a session; the form signs in afterwards.
    // This removes the direct oracle, not the whole class: a scripted caller can
    // still compare its own follow-up sign-in. Email verification is the only
    // full fix and needs a mailer this deployment does not have.
    autoSignIn: false,
    minPasswordLength: 8,
  },
  account: {
    accountLinking: {
      enabled: true,
      // Never attach a provider identity to an existing local row on the
      // strength of an email match alone: anyone can pre-register an address
      // with a password and wait for the real owner to click "Continue with
      // Google". Users connect Google deliberately from Settings instead.
      disableImplicitLinking: true,
    },
  },
  session: {
    cookieCache: {
      enabled: true,
      // A cached session token outlives its revoked row by this much, so keep
      // it short enough that a sign-out takes effect quickly.
      maxAge: 60,
    },
  },
  rateLimit: {
    // Shared across serverless instances instead of one in-memory map per
    // lambda, where every cold start reset the budget.
    enabled: true,
    customStorage: createRateLimitStorage(),
  },
  baseURL: {
    allowedHosts: [
      ...new Set([
        ...appHosts,
        ...(trustedFallbackHost ? [trustedFallbackHost] : []),
      ]),
    ],
    protocol: "auto",
    fallback: fallbackOrigin,
  },
  advanced: {
    // Vercel terminates TLS and forwards the public host and scheme.
    trustedProxyHeaders: true,
  },
  plugins: [nextCookies()],
});
