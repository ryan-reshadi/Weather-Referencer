import { createAnalyzeHandler } from "@/lib/vision/analyze-route";

/**
 * A vision call normally answers in a few seconds. This ceiling exists so the
 * platform is never the one to give up: the provider abort (20s) and the
 * browser timeout (30s) both sit inside it, so a slow model still ends with a
 * message the form can show instead of a bare 504.
 *
 * Kept as a literal: Next reads route segment config statically at build time.
 * `src/lib/vision/timeout-budget.test.ts` holds the three values in order.
 */
export const maxDuration = 60;

const handlers = createAnalyzeHandler();

export const POST = handlers.POST;
export const GET = handlers.GET;
export const PUT = handlers.PUT;
export const PATCH = handlers.PATCH;
export const DELETE = handlers.DELETE;
