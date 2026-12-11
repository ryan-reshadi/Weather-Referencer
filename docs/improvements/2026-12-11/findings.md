# Improvements — Weather Referencer — 2026-12-11

## What this project is

A signed-in web app that turns a five-day Open-Meteo forecast into up to three
ranked outfits per day, built only from the clothes in the account's wardrobe.
One Next.js 16 App Router deployment on Vercel, with Better Auth, Drizzle and
Neon Postgres, plus an optional Gemini photo reader for wardrobe entries.

## Checks run

| Command | Result |
|---|---|
| `npm run typecheck` | pass (before and after the changes) |
| `npm run lint` | pass, 3 warnings before the changes, 0 after |
| `npm test` | pass, 691 tests before, 696 after |
| `npm run build` | pass |

## Findings

| ID | Severity | Confidence | Area | Finding | Evidence |
|---|---|---|---|---|---|
| F1 | S2 | confirmed | location search | A refused search is reported as an outage. The endpoint answers a 429 with the cap that stopped it and a `Retry-After`; the form collapsed every non-401 status into "Location search is unavailable right now.", so a person who reached their own hourly limit was told the service was down and had no reason to wait. | `src/lib/weather/location-search.ts`, `src/components/location-search.tsx`, the 429 branch in `src/app/api/locations/route.ts`; the endpoint's own test asserts the 429 body is "Too many location searches. Try again later." |
| F2 | S2 | confirmed | folder import | After "Stop reading", the dialog kept its read lock until the abandoned request settled (up to 30s). Picking another folder in that window did nothing at all — no photos, no message. If the lock had been released without a token, the old loop could have ended the new review and marked its photos "Not read yet". | `src/components/wardrobe/wardrobe-import-dialog.tsx`: `startImport` returned early on `runningRef`, `stopReading` never cleared it, and `cancelledRef` was a single boolean shared by every run. |
| F3 | S2 | confirmed | forecast | An outfit's own warnings never reached the screen. The engine computes them per outfit and the day banner repeats only the ones every option shares, so a warning that applies to one option (for example rain with no rain-ready outer layer on the "Lighter option") was invisible. The README promises "reasons, warnings, and missing categories" per option. | `src/lib/recommendation/engine.ts` `buildWarnings`/`sharedWarnings`; `src/components/forecast/forecast-workspace.tsx` rendered `reasons` and `missing` but not `outfit.warnings`. |
| F4 | S3 | confirmed | docs | The README documented every environment variable except the two that turn on email verification and password reset, so an operator following it could not enable a feature the code already has. | `src/lib/email/send.ts:15`, `src/lib/auth.ts` `emailEnabled`; `README.md` env table had no `RESEND_API_KEY` or `EMAIL_FROM`. |
| F5 | S4 | confirmed | folder import | The batch cap lived in two modules (`MAX_IMPORT_PHOTOS`, `MAX_IMPORT_ENTRIES`) and was tied to the daily read cap only by a comment. Nothing failed if one number moved. | `MAX_IMPORT_PHOTOS` in `src/lib/wardrobe/bulk-import.ts`, `MAX_IMPORT_ENTRIES` in `src/lib/actions/clothing.ts`. |
| F6 | S4 | confirmed | tooling | Three page tests declared a mock parameter they never read, so every lint run carried warnings and a stricter CI gate would fail. | `src/app/forgot-password/page.test.ts:6`, `src/app/reset-password/page.test.ts:6`, `src/app/verify-email/page.test.ts:10`. |

## Plans written

- [F1 — report a refused search as a limit](plans/01-report-a-refused-search.md)
- [F2 — end the import read loop when it is stopped](plans/02-end-the-stopped-import.md)
- [F3 — show each outfit's own warnings](plans/03-show-outfit-warnings.md)

F4 to F6 were small and clear enough to fix without a separate plan. Every
finding above was fixed in the same pass; each plan records the change and how
to verify it.

## Considered and rejected

- **Saved-place cap can settle a row or two past 12 under a parallel burst.**
  The action's own comment documents it, the count and the insert share one
  statement, and the only cost is to the owner's own list. Working as designed.
- **The import action would reject a piece typed `other`.** `createClothingItems`
  never passes a category, so `resolveCategory` returns null for `other`. No
  path reaches it: photo drafts exclude `other`, and the import type picker has
  no `other` option. Dead branch, not a bug.
- **A duplicate sign-up could name a registered address.** Checked in the
  installed library: Better Auth returns a generic reply whenever
  `requireEmailVerification` or `autoSignIn: false` is set, and this app sets the
  latter. No change needed.
- **The analyze route buffers an oversized chunked body.** Only a signed-in
  account can reach it, and the daily read cap bounds the damage. A streaming
  parser is more risk than the gap.
- **The 60-second session cookie cache delays a sign-out.** Documented in the
  auth config as the price of not reading the session row on every request.
- **One-click removal of a saved place.** The wardrobe has a two-step delete
  because a garment takes effort to describe; a place takes one search to add
  back. Left alone.
- **Lint style nits beyond the three warnings.** Not worth a diff.

## Limits of this pass

- No live database, provider call, or browser session: every behavioural claim
  comes from reading the code and from the test suite, not from a running app.
- The rate-limit SQL was reviewed, not executed against Postgres.
- The recommendation engine was read end to end but not tuned; no finding needed
  a scoring change.
- `docs/plans/` and `docs/superpowers/specs/` were read for intent, not audited
  for drift beyond what the code contradicted.
- The discovery half of the pass (Phase 3: what the product should become next)
  did not run. It starts from one question to the owner about where the product
  should go next, so the answer is not invented here.
