/**
 * Response headers every route gets from `next.config.ts`.
 *
 * Kept in its own module for two reasons: the config imports it, and the test
 * suite only collects files under `src/`. The CSP is deliberately narrow — it
 * only forbids framing and plugin content. A `script-src` policy would need
 * Next's inline bootstrap allowlist, so it is not attempted here.
 */
export const SECURITY_HEADERS = [
  {
    key: "Content-Security-Policy",
    value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'",
  },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
] as const;
