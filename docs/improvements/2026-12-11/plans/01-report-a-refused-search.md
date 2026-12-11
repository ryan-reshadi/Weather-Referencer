# Report a refused location search as its own limit

**Status:** implemented · **Severity:** S2 · **Confidence:** confirmed · **Effort:** S

## Problem

The search endpoint refuses a search past the account's hourly quota (or the
app-wide breaker) with a 429 that names the cap. The form turned every non-401
status into "Location search is unavailable right now.", so the visitor was told
the service was down when they had simply searched too often. Nothing on screen
suggested that waiting would help, and waiting is the only thing that helps.

## Evidence

- `src/app/api/locations/route.ts` answers a 429 with
  `{ error: "Too many location searches. Try again later." }` (per account) or
  `{ error: "Location search is at capacity right now. Try again soon." }`
  (shared breaker), plus a `Retry-After` header.
- `src/lib/weather/location-search.ts` returned only `expired`, `error` or
  `results`; a 429 fell into `error`.
- `src/components/location-search.tsx` shows `SEARCH_FAILED` for `error`.
- `src/app/api/locations/route.test.ts` already asserted the 429 body, so the
  server copy existed and was simply dropped on the way to the form.

## Desired behaviour

A refused search shows the endpoint's own sentence. A real outage keeps the
generic message. An expired session still reloads.

## Approach

Add a `limited` outcome that carries the endpoint's message, and prefer the
endpoint's words over a local fallback. A separate outcome was chosen over
putting the message on `error` so the outage path keeps one meaning; a third
parameter for `Retry-After` was rejected because the server sentence already
tells the visitor to wait, and a countdown would add formatting and tests for
little gain.

## Changes

- `src/lib/weather/location-search.ts`: `SEARCH_LIMITED` fallback, `readError()`,
  and the 429 branch before the generic non-2xx branch.
- `src/components/location-search.tsx`: show `outcome.message` for `limited`.
- `src/app/api/locations/route.ts`: answer the per-account refusal with
  `SEARCH_LIMITED`, so the sentence the route sends and the sentence the client
  falls back to are one constant.
- Tests: two unit cases (body and empty body) and one rendered case; the old
  `it.each` no longer lists 429, because that status now has its own test.

## Risks and rollback

The endpoint's message is user-facing copy from our own route, so rendering it
carries no injection risk (React escapes it). If a future route changed that
body, the fallback still reads correctly. Reverting is a two-file change.

## Verification

```bash
npx vitest run src/lib/weather/location-search.test.ts src/components/location-search.test.ts
npm run typecheck && npm run lint
```

The rendered test fails before the change (it expects the limit sentence and
finds "unavailable") and passes after.

## Out of scope

- Showing the `Retry-After` value as a countdown.
- Caching a refused search, or retrying it automatically.
