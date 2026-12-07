import "server-only";

import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { db } from "@/lib/db";
import * as schema from "@/lib/db/schema";

const googleClientId = process.env.GOOGLE_CLIENT_ID;
const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET;
const configuredOrigin = process.env.BETTER_AUTH_URL?.trim().replace(/\/+$/, "");

/**
 * Every host that serves the app. Sign-in has to start and finish on the same
 * host, so Better Auth derives its base URL from each request instead of
 * pinning one origin. Google matches redirect URIs exactly, so each host here
 * also needs its `/api/auth/callback/google` registered on the OAuth client.
 */
const appHosts = [
  "localhost:3000",
  "127.0.0.1:3000",
  "weather-referencer.vercel.app",
  "weather-referencer-git-main-ryan-reshadis-projects.vercel.app",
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
    requireEmailVerification: false,
    autoSignIn: true,
    minPasswordLength: 8,
  },
  account: {
    accountLinking: {
      enabled: true,
      // Password sign-ups are never marked verified because no verification
      // mailer is configured. Better Auth otherwise refuses to attach Google
      // to that existing user and redirects back with `account_not_linked`,
      // so anyone who registered with a password first could never use Google.
      // Google's own verified address is the proof of ownership in that case.
      requireLocalEmailVerified: false,
    },
  },
  session: {
    cookieCache: {
      enabled: true,
      maxAge: 5 * 60,
    },
  },
  baseURL: {
    allowedHosts: [
      ...new Set([...appHosts, ...(fallbackHost ? [fallbackHost] : [])]),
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
